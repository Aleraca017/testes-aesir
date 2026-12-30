"use client";

import React, {
  Suspense,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Radio,
  Camera,
  Upload,
  Video,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Send,
  X,
  RefreshCw,
  Square,
  CircleDot,
  Check,
  ShieldAlert,
  Compass,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { launchAesirTour } from "@/lib/tour-engine";
import { GERAL_PAGE_TOURS } from "@/constants/page-tours/geral";
import { cn } from "@/lib/utils";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const PUBLIC_API = "/api/public/telecom/relatorios/preencher";

function detectMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return (
    /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua))
  );
}

function wrapCanvasLines(ctx, text, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Grava marca d'água com localização real do dispositivo (endereço decodificado, lat/long e data/hora) sobre a foto em dispositivos móveis.
 */
async function aplicarTimestampFotoCanvas(
  sourceCanvasOrImg,
  { enderecoTexto, latitude, longitude } = {}
) {
  const width =
    sourceCanvasOrImg.videoWidth ||
    sourceCanvasOrImg.naturalWidth ||
    sourceCanvasOrImg.width ||
    1280;
  const height =
    sourceCanvasOrImg.videoHeight ||
    sourceCanvasOrImg.naturalHeight ||
    sourceCanvasOrImg.height ||
    720;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.drawImage(sourceCanvasOrImg, 0, 0, width, height);

  const agora = new Date();
  const dataStr = agora.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const horaStr = agora.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const dataHoraStr = `${dataStr} ${horaStr}`;

  const hasCoords =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    typeof longitude === "number" &&
    Number.isFinite(longitude);
  const latLongStr = hasCoords
    ? `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
    : "Indisponível";

  const fontSize = Math.max(15, Math.round(width * 0.021));
  const padding = Math.round(fontSize * 0.9);
  const lineHeight = Math.round(fontSize * 1.35);

  ctx.font = `600 ${fontSize}px monospace`;
  const maxTextWidth = width - padding * 2;
  const addressLines = wrapCanvasLines(
    ctx,
    `ENDEREÇO: ${enderecoTexto || "Coordenadas registradas pelo GPS do aparelho"}`,
    maxTextWidth
  );
  const allLines = [
    `DATA/HORA: ${dataHoraStr}`,
    `LAT/LONG: ${latLongStr}`,
    ...addressLines,
  ];

  const boxHeight = allLines.length * lineHeight + padding * 1.8;
  const boxY = height - boxHeight;

  ctx.fillStyle = "rgba(0, 0, 0, 0.76)";
  ctx.fillRect(0, boxY, width, boxHeight);

  ctx.fillStyle = "#3b82f6";
  ctx.fillRect(0, boxY, width, 4);

  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "top";
  allLines.forEach((line, idx) => {
    ctx.fillText(line, padding, boxY + padding * 0.9 + idx * lineHeight);
  });

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("CANVAS_BLOB_ERROR"));
          return;
        }
        resolve(
          new File([blob], `campo_${Date.now()}.jpg`, { type: "image/jpeg" })
        );
      },
      "image/jpeg",
      0.88
    );
  });
}

async function fileToImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function PreencherRelatorioContent() {
  const searchParams = useSearchParams();
  const relatorioId = (searchParams.get("id") || "").trim();
  const rawToken = (searchParams.get("token") || "").trim();

  const [isMobile] = useState(detectMobileDevice);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [relatorio, setRelatorio] = useState(null);
  const [schema, setSchema] = useState([]);
  const [completed, setCompleted] = useState(false);

  // Localização real do dispositivo (usada no mobile para carimbar endereço decodificado + lat/long + data/hora)
  const [geoInfo, setGeoInfo] = useState({
    status: "idle", // "idle" | "prompt" | "loading" | "ready" | "denied" | "insecure"
    latitude: null,
    longitude: null,
    enderecoExtenso: "",
  });
  const geoInfoRef = useRef(geoInfo);
  const inFlightGeoPromiseRef = useRef(null);
  const [capturingPhoto, setCapturingPhoto] = useState(false);

  useEffect(() => {
    geoInfoRef.current = geoInfo;
  }, [geoInfo]);

  // Navegação por fases (0..4) e cache temporário em localStorage
  const [faseIdx, setFaseIdx] = useState(0);
  const [respostas, setRespostas] = useState({});
  const [uploadingKey, setUploadingKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const draftHydratedRef = useRef(false);

  // Aba interna da interligação de baterias na Fase 4 ("foto" | "video")
  const [batteryMediaTab, setBatteryMediaTab] = useState("foto");

  const draftStorageKey = relatorioId
    ? `aesir_relatorio_draft_${relatorioId}`
    : "";

  const clearLocalDraft = useCallback(() => {
    if (!draftStorageKey || typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      // ignora restrição de storage
    }
  }, [draftStorageKey]);

  // Modal de Câmera Ao Vivo (Foto Mobile)
  const [cameraTarget, setCameraTarget] = useState(null); // { faseId, campoId }
  const videoPreviewRef = useRef(null);
  const mediaStreamRef = useRef(null);

  // Modal de Gravação de Vídeo Ao Vivo (Fase 4)
  const [videoModalTarget, setVideoModalTarget] = useState(null); // { faseId, campoId }
  const videoRecPreviewRef = useRef(null);
  const videoRecStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const tourDriverRef = useRef(null);

  useEffect(() => {
    return () => {
      if (tourDriverRef.current) {
        try {
          tourDriverRef.current.destroy();
        } catch {
          // ignora erro no cleanup
        }
        tourDriverRef.current = null;
      }
    };
  }, []);

  const handleStartTour = () => {
    if (tourDriverRef.current) {
      try {
        tourDriverRef.current.destroy();
      } catch {
        // ignora erro no cleanup
      }
      tourDriverRef.current = null;
    }

    const instance = launchAesirTour({
      ...GERAL_PAGE_TOURS["/public/telecom/relatorios/preencher"],
      onDestroyed: () => {
        if (tourDriverRef.current === instance) {
          tourDriverRef.current = null;
        }
      },
    });
    tourDriverRef.current = instance;
  };

  const publicFetch = useCallback(
    (url, init = {}) => {
      const headers = new Headers(init.headers || {});
      if (rawToken) {
        headers.set("Authorization", `Bearer ${rawToken}`);
      }
      return fetch(url, { ...init, headers });
    },
    [rawToken]
  );

  // Carrega dados do relatório público
  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!relatorioId || !rawToken) {
        if (isMounted) {
          setAuthError("Link de preenchimento incompleto ou inválido.");
          setLoading(false);
        }
        return;
      }

      try {
        const res = await publicFetch(
          `${PUBLIC_API}?id=${encodeURIComponent(relatorioId)}`,
          { method: "GET", cache: "no-store" }
        );
        const data = await res.json();
        if (!isMounted) return;

        if (!res.ok) {
          if (res.status === 410 && draftStorageKey && typeof window !== "undefined") {
            try {
              window.localStorage.removeItem(draftStorageKey);
            } catch {
              // ignora
            }
          }
          setAuthError(
            data.error || "Este link não é válido ou já foi utilizado."
          );
          setLoading(false);
          return;
        }

        const loadedSchema = data.schema || [];
        setRelatorio(data.relatorio);
        setSchema(loadedSchema);

        if (draftStorageKey && typeof window !== "undefined") {
          try {
            const rawDraft = window.localStorage.getItem(draftStorageKey);
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft);
              if (
                parsed &&
                typeof parsed === "object" &&
                parsed.respostas &&
                typeof parsed.respostas === "object"
              ) {
                setRespostas(parsed.respostas);
                if (typeof parsed.faseIdx === "number" && loadedSchema.length > 0) {
                  setFaseIdx(
                    Math.max(0, Math.min(parsed.faseIdx, loadedSchema.length - 1))
                  );
                }
                if (
                  parsed.batteryMediaTab === "foto" ||
                  parsed.batteryMediaTab === "video"
                ) {
                  setBatteryMediaTab(parsed.batteryMediaTab);
                }
                if (Object.keys(parsed.respostas).length > 0) {
                  setDraftRestored(true);
                }
              }
            }
          } catch {
            // ignora rascunho corrompido ou storage bloqueado
          }
        }
        draftHydratedRef.current = true;
      } catch {
        if (isMounted) {
          setAuthError("Falha de conexão ao validar o relatório.");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    load();
    return () => {
      isMounted = false;
    };
  }, [relatorioId, rawToken, publicFetch, draftStorageKey]);

  // Persiste rascunho temporário automaticamente no navegador
  useEffect(() => {
    if (
      !draftHydratedRef.current ||
      !draftStorageKey ||
      completed ||
      typeof window === "undefined"
    ) {
      return;
    }
    try {
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          respostas,
          faseIdx,
          batteryMediaTab,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // ignora erro de quota ou modo privado
    }
  }, [respostas, faseIdx, batteryMediaTab, draftStorageKey, completed]);

  // Solicita geolocalização real do dispositivo móvel preservando o gesto do usuário (toque)
  const solicitarLocalizacaoMobile = useCallback(
    ({ silentToast = false, forceRefresh = false } = {}) => {
      if (!forceRefresh && inFlightGeoPromiseRef.current) {
        return inFlightGeoPromiseRef.current;
      }

      if (typeof window !== "undefined" && !window.isSecureContext) {
        const nextInsecure = { ...geoInfoRef.current, status: "insecure" };
        geoInfoRef.current = nextInsecure;
        setGeoInfo(nextInsecure);
        if (!silentToast) {
          toast.error("Conexão sem HTTPS no celular", {
            description:
              "Navegadores móveis só abrem o pedido de GPS e Câmera em endereços HTTPS.",
          });
        }
        return Promise.resolve(null);
      }

      if (typeof navigator === "undefined" || !navigator.geolocation) {
        const nextDenied = { ...geoInfoRef.current, status: "denied" };
        geoInfoRef.current = nextDenied;
        setGeoInfo(nextDenied);
        if (!silentToast) {
          toast.error("GPS indisponível neste navegador.");
        }
        return Promise.resolve(null);
      }

      const loadingState = { ...geoInfoRef.current, status: "loading" };
      geoInfoRef.current = loadingState;
      setGeoInfo(loadingState);

      const processarSucesso = async (pos, resolve) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let enderecoExtenso = "";

        try {
          const res = await publicFetch(
            `${PUBLIC_API}?id=${encodeURIComponent(
              relatorioId
            )}&action=reverse_geocode&lat=${lat}&lng=${lng}`,
            { method: "GET", cache: "no-store" }
          );
          const data = await res.json();
          if (res.ok && data.enderecoExtenso) {
            enderecoExtenso = data.enderecoExtenso;
          }
        } catch {
          // Mantém coordenadas reais do dispositivo caso a decodificação falhe sem internet
        }

        const nextGeo = {
          status: "ready",
          latitude: lat,
          longitude: lng,
          enderecoExtenso:
            enderecoExtenso || "Endereço aproximado pelas coordenadas GPS",
        };
        geoInfoRef.current = nextGeo;
        setGeoInfo(nextGeo);
        inFlightGeoPromiseRef.current = null;
        resolve(nextGeo);
      };

      // IMPORTANTE: getCurrentPosition deve rodar sincronamente no clique para iOS/Android exibir o prompt nativo
      const geoPromise = new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            processarSucesso(pos, resolve);
          },
          (err) => {
            // Se falhou por timeout (3) ou indisponibilidade de alta precisão (2), tenta rede/Wi-Fi
            if (err?.code === 2 || err?.code === 3) {
              navigator.geolocation.getCurrentPosition(
                (posFallback) => {
                  processarSucesso(posFallback, resolve);
                },
                (errFallback) => {
                  const deniedState = {
                    ...geoInfoRef.current,
                    status: "denied",
                  };
                  geoInfoRef.current = deniedState;
                  setGeoInfo(deniedState);
                  inFlightGeoPromiseRef.current = null;
                  if (!silentToast) {
                    toast.error("Não foi possível obter o GPS do aparelho", {
                      description:
                        errFallback?.code === 1
                          ? "Permissão bloqueada no navegador. Libere a Localização no ícone de cadeado ao lado da URL."
                          : "Verifique se a Localização (GPS) do aparelho está ativada.",
                    });
                  }
                  resolve(null);
                },
                {
                  enableHighAccuracy: false,
                  timeout: 12000,
                  maximumAge: forceRefresh ? 0 : 60000,
                }
              );
              return;
            }

            const deniedState = { ...geoInfoRef.current, status: "denied" };
            geoInfoRef.current = deniedState;
            setGeoInfo(deniedState);
            inFlightGeoPromiseRef.current = null;
            if (!silentToast) {
              toast.error("Permissão de localização bloqueada", {
                description:
                  "Toque no ícone de cadeado/configurações na barra de endereço do navegador e permita Localização.",
              });
            }
            resolve(null);
          },
          {
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: forceRefresh ? 0 : 30000,
          }
        );
      });

      inFlightGeoPromiseRef.current = geoPromise;
      return geoPromise;
    },
    [publicFetch, relatorioId]
  );

  // Verifica estado inicial da permissão sem disparar erro automático sem gesto do usuário
  useEffect(() => {
    if (loading || !relatorio || !isMobile || geoInfo.status !== "idle") return;

    let cancelled = false;
    async function checkInitialPermission() {
      if (typeof window !== "undefined" && !window.isSecureContext) {
        if (!cancelled) {
          setGeoInfo((prev) => ({ ...prev, status: "insecure" }));
        }
        return;
      }

      if (navigator.permissions?.query) {
        try {
          const perm = await navigator.permissions.query({
            name: "geolocation",
          });
          if (cancelled) return;
          if (perm.state === "granted") {
            solicitarLocalizacaoMobile({ silentToast: true });
          } else if (perm.state === "denied") {
            setGeoInfo((prev) => ({ ...prev, status: "denied" }));
          } else {
            setGeoInfo((prev) => ({ ...prev, status: "prompt" }));
          }
          return;
        } catch {
          // Safari antigo não suporta query('geolocation') -> aguarda toque explícito
        }
      }

      if (!cancelled) {
        setGeoInfo((prev) => ({ ...prev, status: "prompt" }));
      }
    }

    checkInitialPermission();
    return () => {
      cancelled = true;
    };
  }, [loading, relatorio, isMobile, geoInfo.status, solicitarLocalizacaoMobile]);

  const stopCameraStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopVideoRecStream = useCallback(() => {
    if (videoRecStreamRef.current) {
      videoRecStreamRef.current.getTracks().forEach((t) => t.stop());
      videoRecStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      stopVideoRecStream();
    };
  }, [stopCameraStream, stopVideoRecStream]);

  useEscapeToClose(
    Boolean(cameraTarget),
    () => {
      stopCameraStream();
      setCameraTarget(null);
    },
    { enabled: !capturingPhoto }
  );
  useEscapeToClose(
    Boolean(videoModalTarget),
    () => {
      stopVideoRecStream();
      setVideoModalTarget(null);
      setIsRecording(false);
    },
    { enabled: !isRecording }
  );

  const setCampoResposta = (faseId, campoId, updater) => {
    setRespostas((prev) => {
      const faseAtual = prev[faseId] || {};
      const valorAtual = faseAtual[campoId];
      const proximoValor =
        typeof updater === "function" ? updater(valorAtual) : updater;
      return {
        ...prev,
        [faseId]: {
          ...faseAtual,
          [campoId]: proximoValor,
        },
      };
    });
  };

  const uploadArquivoStorage = async ({ file, faseId, campoId, subKey }) => {
    const trackKey = `${faseId}.${campoId}.${subKey}`;
    setUploadingKey(trackKey);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("campoId", `${faseId}_${campoId}_${subKey}`);

      const res = await publicFetch(
        `${PUBLIC_API}?id=${encodeURIComponent(relatorioId)}`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro no envio da mídia", {
          description: data.error || "Tente novamente.",
        });
        return null;
      }

      setCampoResposta(faseId, campoId, (curr) => ({
        ...(curr && typeof curr === "object" ? curr : {}),
        [subKey]: data.midia,
      }));
      toast.success(subKey === "video" ? "Vídeo enviado!" : "Foto registrada!");
      return data.midia;
    } catch {
      toast.error("Falha de conexão ao enviar arquivo.");
      return null;
    } finally {
      setUploadingKey("");
    }
  };

  // Abre câmera ao vivo no mobile disparando GPS e Câmera no mesmo gesto do usuário
  const abrirCameraMobile = async (faseId, campoId) => {
    if (typeof window !== "undefined" && !window.isSecureContext) {
      toast.error("Conexão sem HTTPS no celular", {
        description:
          "Navegadores móveis exigem HTTPS para acessar GPS e Câmera.",
      });
      return;
    }

    if (
      geoInfoRef.current.status !== "ready" &&
      geoInfoRef.current.status !== "loading"
    ) {
      solicitarLocalizacaoMobile({ silentToast: true });
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      toast.error("Câmera direta indisponível neste navegador", {
        description: "Use o botão 'Câmera Nativa' ao lado.",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraTarget({ faseId, campoId });
      setTimeout(() => {
        if (videoPreviewRef.current) {
          videoPreviewRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      toast.error("Permissão de câmera negada", {
        description: "Autorize o uso da câmera para tirar a foto do local.",
      });
    }
  };

  const capturarFotoCameraAoVivo = async () => {
    if (!cameraTarget || !videoPreviewRef.current || capturingPhoto) return;
    const { faseId, campoId } = cameraTarget;

    setCapturingPhoto(true);
    try {
      let currentGeo = geoInfoRef.current;
      if (
        !currentGeo ||
        currentGeo.status !== "ready" ||
        typeof currentGeo.latitude !== "number" ||
        typeof currentGeo.longitude !== "number"
      ) {
        currentGeo = await solicitarLocalizacaoMobile();
      }

      if (
        !currentGeo ||
        typeof currentGeo.latitude !== "number" ||
        typeof currentGeo.longitude !== "number"
      ) {
        toast.error("Localização do dispositivo obrigatória", {
          description:
            "Ative e permita o GPS do aparelho para gravar seu endereço, lat/long e data/hora na foto.",
        });
        return;
      }

      const watermarkedFile = await aplicarTimestampFotoCanvas(
        videoPreviewRef.current,
        {
          enderecoTexto: currentGeo.enderecoExtenso,
          latitude: currentGeo.latitude,
          longitude: currentGeo.longitude,
        }
      );
      stopCameraStream();
      setCameraTarget(null);
      await uploadArquivoStorage({
        file: watermarkedFile,
        faseId,
        campoId,
        subKey: "foto",
      });
    } catch {
      toast.error("Não foi possível processar a foto.");
    } finally {
      setCapturingPhoto(false);
    }
  };

  // Handler de arquivo (No desktop sobe direto sem timestamp; no mobile aplica carimbo com localização real do dispositivo)
  const handleFilePhotoChange = async (e, faseId, campoId) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    if (!isMobile) {
      await uploadArquivoStorage({
        file: rawFile,
        faseId,
        campoId,
        subKey: "foto",
      });
      return;
    }

    try {
      let currentGeo = geoInfoRef.current;
      if (
        !currentGeo ||
        currentGeo.status !== "ready" ||
        typeof currentGeo.latitude !== "number" ||
        typeof currentGeo.longitude !== "number"
      ) {
        currentGeo = await solicitarLocalizacaoMobile();
      }

      if (
        !currentGeo ||
        typeof currentGeo.latitude !== "number" ||
        typeof currentGeo.longitude !== "number"
      ) {
        toast.error("Localização do dispositivo obrigatória", {
          description:
            "Permita o GPS do celular antes de enviar a foto para gravar seu endereço e coordenadas reais.",
        });
        return;
      }

      const imgEl = await fileToImageElement(rawFile);
      const watermarked = await aplicarTimestampFotoCanvas(imgEl, {
        enderecoTexto: currentGeo.enderecoExtenso,
        latitude: currentGeo.latitude,
        longitude: currentGeo.longitude,
      });
      await uploadArquivoStorage({
        file: watermarked,
        faseId,
        campoId,
        subKey: "foto",
      });
    } catch {
      toast.error("Erro ao gravar carimbo na foto.");
    }
  };

  // Gravação de vídeo ao vivo na Fase 4
  const abrirGravadorVideo = async (faseId, campoId) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error("Gravação direta não suportada neste navegador", {
        description: "Selecione o vídeo gravado pelo seletor de arquivo.",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: true,
      });
      videoRecStreamRef.current = stream;
      setVideoModalTarget({ faseId, campoId });
      setRecordingSeconds(0);
      setIsRecording(false);
      setTimeout(() => {
        if (videoRecPreviewRef.current) {
          videoRecPreviewRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      toast.error("Não foi possível acessar câmera/microfone para vídeo.");
    }
  };

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

  const iniciarGravacaoVideo = () => {
    if (!videoRecStreamRef.current || !videoModalTarget) return;
    recordedChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : MediaRecorder.isTypeSupported("video/mp4")
      ? "video/mp4"
      : "";

    const recorder = mimeType
      ? new MediaRecorder(videoRecStreamRef.current, { mimeType })
      : new MediaRecorder(videoRecStreamRef.current);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = async () => {
      const { faseId, campoId } = videoModalTarget;
      const finalType = recorder.mimeType || "video/webm";
      const ext = finalType.includes("mp4") ? "mp4" : "webm";
      const blob = new Blob(recordedChunksRef.current, { type: finalType });
      const file = new File([blob], `interligacao_${Date.now()}.${ext}`, {
        type: finalType,
      });
      stopVideoRecStream();
      setVideoModalTarget(null);
      setIsRecording(false);
      await uploadArquivoStorage({
        file,
        faseId,
        campoId,
        subKey: "video",
      });
    };

    mediaRecorderRef.current = recorder;
    recorder.start();
    setRecordingSeconds(0);
    setIsRecording(true);
  };

  const pararGravacaoVideo = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const validarFaseAtual = (fase) => {
    if (!fase) return true;
    const respFase = respostas[fase.id] || {};

    for (const campo of fase.campos || []) {
      const val = respFase[campo.id];
      if (campo.tipo === "checklist_buttons") {
        if (campo.obrigatorio && (!Array.isArray(val) || val.length === 0)) {
          toast.error("Checklist pendente", {
            description: `Selecione ao menos um item em "${campo.label}".`,
          });
          return false;
        }
      } else if (campo.tipo === "photo_only") {
        if (campo.obrigatorio && !val?.foto?.url) {
          toast.error("Foto obrigatória", {
            description: `Registre a foto em "${campo.label}".`,
          });
          return false;
        }
      } else if (campo.tipo === "conditional_photo") {
        if (campo.obrigatorio && typeof val?.possui !== "boolean") {
          toast.error("Resposta obrigatória", {
            description: `Responda Sim ou Não em "${campo.label}".`,
          });
          return false;
        }
        const precisaFoto =
          val?.possui === true || Boolean(campo.fotoObrigatoriaMesmoSeNao);
        if (campo.obrigatorio && precisaFoto && !val?.foto?.url) {
          toast.error("Foto obrigatória", {
            description: `Envie a foto exigida em "${campo.label}".`,
          });
          return false;
        }
      } else if (campo.tipo === "battery_interconnection") {
        if (campo.obrigatorio && typeof val?.possui !== "boolean") {
          toast.error("Resposta obrigatória", {
            description: `Responda "${campo.label}".`,
          });
          return false;
        }
        if (val?.possui === true) {
          if (!val?.foto?.url) {
            toast.error("Foto obrigatória", {
              description: "Registre a foto da interligação de baterias.",
            });
            return false;
          }
          if (campo.videoObrigatorioSeSim && !val?.video?.url) {
            toast.error("Vídeo obrigatório", {
              description:
                "Grave ou envie o vídeo na aba de vídeo da interligação de baterias.",
            });
            return false;
          }
        }
      }
    }
    return true;
  };

  const handleFinalizarEnvio = async () => {
    const faseAtual = schema[faseIdx];
    if (!validarFaseAtual(faseAtual)) return;

    setSubmitting(true);
    try {
      const res = await publicFetch(
        `${PUBLIC_API}?id=${encodeURIComponent(relatorioId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            respostas,
            dispositivoModo: isMobile ? "mobile" : "desktop",
            localizacaoCapturada:
              geoInfo.status === "ready"
                ? {
                    latitude: geoInfo.latitude,
                    longitude: geoInfo.longitude,
                    enderecoExtenso: geoInfo.enderecoExtenso,
                  }
                : null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Não foi possível finalizar", {
          description: data.error || "Verifique os campos obrigatórios.",
        });
        return;
      }

      clearLocalDraft();
      setDraftRestored(false);
      setCompleted(true);
      toast.success("Relatório enviado com sucesso!");
    } catch {
      toast.error("Falha de conexão ao enviar relatório.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderPhotoBlock = (faseId, campo, valorAtual) => {
    const trackKey = `${faseId}.${campo.id}.foto`;
    const isUploading = uploadingKey === trackKey;
    const foto = valorAtual?.foto;

    return (
      <div className="space-y-2.5 pt-1">
        {foto?.url && (
          <div className="relative inline-block overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={foto.url}
              alt={campo.label}
              className="h-44 w-full max-w-xs object-cover"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {isMobile ? (
            <>
              <Button
                type="button"
                size="sm"
                disabled={Boolean(uploadingKey)}
                onClick={() => abrirCameraMobile(faseId, campo.id)}
                className="bg-blue-600 text-white hover:bg-blue-700 text-xs"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                {foto?.url ? "Tirar Outra Foto" : "Tirar Foto (Câmera)"}
              </Button>

              <label
                onClick={(e) => {
                  if (geoInfoRef.current.status !== "ready") {
                    e.preventDefault();
                    toast.info("Confirme a localização GPS primeiro", {
                      description:
                        "Assim que o endereço do seu aparelho for obtido, toque novamente em Câmera Nativa.",
                    });
                    solicitarLocalizacaoMobile();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <Camera className="h-3.5 w-3.5 text-blue-500" />
                Câmera Nativa
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={Boolean(uploadingKey)}
                  onChange={(e) => handleFilePhotoChange(e, faseId, campo.id)}
                  className="hidden"
                />
              </label>
            </>
          ) : (
            <label className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer">
              {isUploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {foto?.url ? "Substituir Imagem" : "Carregar Imagem"}
              <input
                type="file"
                accept="image/*"
                disabled={Boolean(uploadingKey)}
                onChange={(e) => handleFilePhotoChange(e, faseId, campo.id)}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-zinc-500">
        <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        <span className="text-xs">Validando credencial do relatório...</span>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md border-red-500/30 bg-white dark:bg-zinc-950">
          <CardContent className="p-6 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-bold">Acesso Indisponível</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {authError}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md border-emerald-500/30 bg-white dark:bg-zinc-950">
          <CardContent className="p-8 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold">Relatório de Campo Enviado!</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Todas as fases, fotos e mídias do site{" "}
              <strong>{relatorio?.siteNome}</strong> foram registradas com
              sucesso para validação interna.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const faseAtual = schema[faseIdx];
  const respFaseAtual = (faseAtual && respostas[faseAtual.id]) || {};

  return (
    <div className="min-h-screen pb-16">
      {/* Topbar pública com alternador de tema */}
      <header
        data-tour="preencher-relatorio-cabecalho"
        className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950/90"
      >
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <Radio className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">
                {relatorio?.siteNome}
              </p>
              <p className="text-[11px] text-zinc-500 truncate">
                {relatorio?.tipoServico} • MSAN: {relatorio?.codigoMsan || "—"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleStartTour}
              aria-label="Abrir guia da página"
              title="Guia da página"
            >
              <Compass className="h-4 w-4" />
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 pt-5 space-y-5">
        {draftRestored && (
          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="text-blue-700 dark:text-blue-300 font-medium">
              Rascunho temporário restaurado — seus dados preenchidos foram
              mantidos.
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                clearLocalDraft();
                setRespostas({});
                setFaseIdx(0);
                setDraftRestored(false);
                toast.success("Rascunho limpo.");
              }}
              className="h-7 text-[11px] text-blue-700 hover:bg-blue-500/20 dark:text-blue-300 shrink-0"
            >
              Limpar rascunho
            </Button>
          </div>
        )}

        {/* Status GPS no Mobile */}
        {isMobile && (
          <div
            data-tour="preencher-relatorio-gps"
            className={cn(
              "rounded-xl border px-3.5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs",
              geoInfo.status === "insecure"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                : geoInfo.status === "ready"
                ? "border-emerald-500/30 bg-emerald-500/5"
                : "border-blue-500/30 bg-blue-500/5"
            )}
          >
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <MapPin
                className={cn(
                  "h-4 w-4 shrink-0 mt-0.5 sm:mt-0",
                  geoInfo.status === "ready"
                    ? "text-emerald-500"
                    : geoInfo.status === "insecure"
                    ? "text-amber-500"
                    : "text-blue-500"
                )}
              />
              <div className="min-w-0 space-y-0.5">
                <span className="leading-relaxed block">
                  {geoInfo.status === "ready"
                    ? geoInfo.enderecoExtenso
                    : geoInfo.status === "loading"
                    ? "Obtendo coordenadas GPS e decodificando endereço do aparelho..."
                    : geoInfo.status === "insecure"
                    ? "Acesso sem HTTPS detectado: navegadores no celular bloqueiam o pedido de GPS e câmera ao vivo em HTTP. Abra o link com HTTPS."
                    : geoInfo.status === "denied"
                    ? "Localização bloqueada no navegador. Libere no cadeado ao lado da URL e toque em Permitir GPS."
                    : "Toque em Permitir GPS para capturar o endereço e coordenadas reais do seu aparelho."}
                </span>
                {geoInfo.status === "ready" &&
                  typeof geoInfo.latitude === "number" &&
                  typeof geoInfo.longitude === "number" && (
                    <span className="block font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      LAT/LONG: {geoInfo.latitude.toFixed(6)},{" "}
                      {geoInfo.longitude.toFixed(6)}
                    </span>
                  )}
              </div>
            </div>
            {geoInfo.status !== "insecure" && (
              <Button
                type="button"
                size="sm"
                variant={geoInfo.status === "ready" ? "outline" : "default"}
                onClick={() =>
                  solicitarLocalizacaoMobile({
                    forceRefresh: geoInfo.status === "ready",
                  })
                }
                disabled={geoInfo.status === "loading"}
                className={cn(
                  "text-xs shrink-0",
                  geoInfo.status !== "ready" &&
                    "bg-blue-600 text-white hover:bg-blue-700"
                )}
              >
                {geoInfo.status === "loading" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {geoInfo.status === "ready" ? "Atualizar GPS" : "Permitir GPS"}
              </Button>
            )}
          </div>
        )}

        {/* Stepper das 5 Fases */}
        <div data-tour="preencher-relatorio-fases" className="grid grid-cols-5 gap-1.5">
          {schema.map((f, i) => {
            const active = i === faseIdx;
            const done = i < faseIdx;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  if (i <= faseIdx) setFaseIdx(i);
                }}
                className={cn(
                  "rounded-lg border px-2 py-2 text-center transition-colors",
                  active
                    ? "border-blue-500 bg-blue-600 text-white font-bold"
                    : done
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold cursor-pointer"
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-400 text-xs"
                )}
              >
                <span className="text-[11px] block">Fase {i + 1}</span>
              </button>
            );
          })}
        </div>

        {/* Card da Fase Atual */}
        {faseAtual && (
          <Card
            data-tour="preencher-relatorio-campos"
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm"
          >
            <CardHeader className="pb-3">
              <h2 className="text-lg font-bold">{faseAtual.titulo}</h2>
              {faseAtual.subtitulo && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {faseAtual.subtitulo}
                </p>
              )}
            </CardHeader>

            <CardContent className="space-y-5">
              {(faseAtual.campos || []).map((campo) => {
                const val = respFaseAtual[campo.id];

                // 1. Checklist de botões (Fase 1)
                if (campo.tipo === "checklist_buttons") {
                  const selecionados = Array.isArray(val) ? val : [];
                  return (
                    <div key={campo.id} className="space-y-3">
                      <Label>{campo.label} *</Label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {(campo.opcoes || []).map((op) => {
                          const marcado = selecionados.includes(op);
                          return (
                            <button
                              key={op}
                              type="button"
                              onClick={() => {
                                const next = marcado
                                  ? selecionados.filter((x) => x !== op)
                                  : [...selecionados, op];
                                setCampoResposta(faseAtual.id, campo.id, next);
                              }}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-xl border px-3 py-3 text-left text-xs font-semibold transition-colors cursor-pointer",
                                marcado
                                  ? "border-blue-500 bg-blue-600 text-white shadow-xs"
                                  : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                              )}
                            >
                              <span className="truncate">{op}</span>
                              {marcado && (
                                <Check className="h-3.5 w-3.5 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                // 2. Foto Direta
                if (campo.tipo === "photo_only") {
                  return (
                    <div
                      key={campo.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-2"
                    >
                      <Label className="text-sm font-semibold">
                        {campo.label} {campo.obrigatorio ? "*" : ""}
                      </Label>
                      {campo.descricao && (
                        <p className="text-xs text-zinc-500">
                          {campo.descricao}
                        </p>
                      )}
                      {renderPhotoBlock(faseAtual.id, campo, val)}
                    </div>
                  );
                }

                // 3. Pergunta condicional Sim/Não + Foto
                if (campo.tipo === "conditional_photo") {
                  const possui = val?.possui;
                  const mostrarFoto =
                    possui === true ||
                    (possui === false && Boolean(campo.fotoObrigatoriaMesmoSeNao));

                  return (
                    <div
                      key={campo.id}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                    >
                      <div className="space-y-1">
                        <Label className="text-sm font-semibold">
                          {campo.label} *
                        </Label>
                        {campo.descricao && (
                          <p className="text-xs text-zinc-500">
                            {campo.descricao}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCampoResposta(faseAtual.id, campo.id, (curr) => ({
                              ...(curr || {}),
                              possui: true,
                            }))
                          }
                          className={cn(
                            "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                            possui === true
                              ? "border-blue-500 bg-blue-600 text-white"
                              : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
                          )}
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCampoResposta(faseAtual.id, campo.id, (curr) => ({
                              ...(curr || {}),
                              possui: false,
                            }))
                          }
                          className={cn(
                            "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                            possui === false
                              ? "border-blue-500 bg-blue-600 text-white"
                              : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
                          )}
                        >
                          Não
                        </button>
                      </div>

                      {mostrarFoto && (
                        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                          {possui === false && campo.fotoObrigatoriaMesmoSeNao && (
                            <p className="mb-2 text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Foto obrigatória mesmo quando marcado &ldquo;Não&rdquo;.
                            </p>
                          )}
                          {renderPhotoBlock(faseAtual.id, campo, val)}
                        </div>
                      )}
                    </div>
                  );
                }

                // 4. Interligação de Baterias (Fase 4 — com aba de gravar vídeo quando Sim)
                if (campo.tipo === "battery_interconnection") {
                  const possui = val?.possui;
                  const videoTrackKey = `${faseAtual.id}.${campo.id}.video`;
                  const uploadingVideo = uploadingKey === videoTrackKey;

                  return (
                    <div
                      key={campo.id}
                      className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-3"
                    >
                      <div className="space-y-1">
                        <Label className="text-sm font-semibold">
                          {campo.label} *
                        </Label>
                        {campo.descricao && (
                          <p className="text-xs text-zinc-500">
                            {campo.descricao}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setCampoResposta(faseAtual.id, campo.id, (curr) => ({
                              ...(curr || {}),
                              possui: true,
                            }))
                          }
                          className={cn(
                            "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                            possui === true
                              ? "border-blue-500 bg-blue-600 text-white"
                              : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                          )}
                        >
                          Sim (Houve Interligação)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCampoResposta(faseAtual.id, campo.id, (curr) => ({
                              ...(curr || {}),
                              possui: false,
                            }))
                          }
                          className={cn(
                            "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                            possui === false
                              ? "border-blue-500 bg-blue-600 text-white"
                              : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
                          )}
                        >
                          Não
                        </button>
                      </div>

                      {possui === true && (
                        <div className="pt-3 border-t border-blue-500/20 space-y-3">
                          <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950">
                            <button
                              type="button"
                              onClick={() => setBatteryMediaTab("foto")}
                              className={cn(
                                "px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer",
                                batteryMediaTab === "foto"
                                  ? "bg-blue-600 text-white"
                                  : "text-zinc-600 dark:text-zinc-400"
                              )}
                            >
                              <Camera className="h-3.5 w-3.5" />
                              Foto {val?.foto?.url ? "✓" : "*"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setBatteryMediaTab("video")}
                              className={cn(
                                "px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 cursor-pointer",
                                batteryMediaTab === "video"
                                  ? "bg-blue-600 text-white"
                                  : "text-zinc-600 dark:text-zinc-400"
                              )}
                            >
                              <Video className="h-3.5 w-3.5" />
                              Gravar Vídeo {val?.video?.url ? "✓" : "*"}
                            </button>
                          </div>

                          {batteryMediaTab === "foto" ? (
                            renderPhotoBlock(faseAtual.id, campo, val)
                          ) : (
                            <div className="space-y-3">
                              {val?.video?.url && (
                                <video
                                  src={val.video.url}
                                  controls
                                  className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-black"
                                />
                              )}
                              <div className="flex flex-wrap items-center gap-2">
                                {isMobile && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={Boolean(uploadingKey)}
                                    onClick={() =>
                                      abrirGravadorVideo(faseAtual.id, campo.id)
                                    }
                                    className="bg-blue-600 text-white hover:bg-blue-700 text-xs"
                                  >
                                    {uploadingVideo ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Video className="h-3.5 w-3.5" />
                                    )}
                                    {val?.video?.url
                                      ? "Gravar Outro Vídeo"
                                      : "Gravar Vídeo pela Câmera"}
                                  </Button>
                                )}

                                <label className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900">
                                  {uploadingVideo ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="h-3.5 w-3.5 text-blue-500" />
                                  )}
                                  {isMobile ? "Capturar / Enviar Vídeo" : "Carregar Vídeo"}
                                  <input
                                    type="file"
                                    accept="video/*"
                                    capture={isMobile ? "environment" : undefined}
                                    disabled={Boolean(uploadingKey)}
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = "";
                                      if (!f) return;
                                      await uploadArquivoStorage({
                                        file: f,
                                        faseId: faseAtual.id,
                                        campoId: campo.id,
                                        subKey: "video",
                                      });
                                    }}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                // 5. Textarea
                if (campo.tipo === "textarea") {
                  return (
                    <div key={campo.id} className="space-y-1.5">
                      <Label htmlFor={campo.id}>{campo.label}</Label>
                      <textarea
                        id={campo.id}
                        rows={4}
                        value={typeof val === "string" ? val : ""}
                        onChange={(e) =>
                          setCampoResposta(faseAtual.id, campo.id, e.target.value)
                        }
                        placeholder={campo.descricao || "Digite aqui..."}
                        className="w-full rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                      />
                    </div>
                  );
                }

                return null;
              })}

              {/* Botões de Navegação entre Fases */}
              <div
                data-tour="preencher-relatorio-navegacao"
                className="flex items-center justify-between pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80"
              >
                <Button
                  type="button"
                  variant="outline"
                  disabled={faseIdx === 0 || submitting}
                  onClick={() => setFaseIdx((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </Button>

                {faseIdx < schema.length - 1 ? (
                  <Button
                    type="button"
                    onClick={() => {
                      if (validarFaseAtual(faseAtual)) {
                        setFaseIdx((i) => i + 1);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }
                    }}
                    className="bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Próxima Fase
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={submitting || Boolean(uploadingKey)}
                    onClick={handleFinalizarEnvio}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Enviar Relatório
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal de Câmera Ao Vivo (Mobile Foto com Carimbo) */}
      <AnimatePresence>
        {cameraTarget && (
          <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">
                  {geoInfo.status === "ready"
                    ? geoInfo.enderecoExtenso
                    : geoInfo.status === "loading"
                    ? "Obtendo GPS do dispositivo..."
                    : "Aguardando permissão de GPS do dispositivo"}
                </p>
                {geoInfo.status === "ready" &&
                  typeof geoInfo.latitude === "number" &&
                  typeof geoInfo.longitude === "number" && (
                    <p className="text-[11px] font-mono text-zinc-400 truncate">
                      {geoInfo.latitude.toFixed(6)}, {geoInfo.longitude.toFixed(6)}
                    </p>
                  )}
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraTarget(null);
                }}
                className="rounded-full bg-zinc-800 p-2 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center overflow-hidden">
              <video
                ref={videoPreviewRef}
                autoPlay
                playsInline
                muted
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="p-6 flex items-center justify-center">
              <Button
                type="button"
                size="lg"
                disabled={capturingPhoto}
                onClick={capturarFotoCameraAoVivo}
                className="rounded-full bg-blue-600 px-8 text-white hover:bg-blue-700"
              >
                {capturingPhoto ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Camera className="h-5 w-5" />
                )}
                {capturingPhoto
                  ? "Obtendo GPS e Gravando..."
                  : "Capturar com GPS e Data/Hora"}
              </Button>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Gravação de Vídeo Ao Vivo (Fase 4) */}
      <AnimatePresence>
        {videoModalTarget && (
          <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
            <div className="flex items-center justify-between p-4">
              <span className="text-xs font-mono font-bold text-red-400">
                {isRecording ? `REC • ${recordingSeconds}s` : "Pronto para gravar"}
              </span>
              <button
                type="button"
                onClick={() => {
                  stopVideoRecStream();
                  setVideoModalTarget(null);
                  setIsRecording(false);
                }}
                className="rounded-full bg-zinc-800 p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 flex items-center justify-center overflow-hidden">
              <video
                ref={videoRecPreviewRef}
                autoPlay
                playsInline
                muted
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="p-6 flex items-center justify-center">
              {!isRecording ? (
                <Button
                  type="button"
                  size="lg"
                  onClick={iniciarGravacaoVideo}
                  className="rounded-full bg-red-600 px-8 text-white hover:bg-red-700"
                >
                  <CircleDot className="h-5 w-5" />
                  Iniciar Gravação
                </Button>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  onClick={pararGravacaoVideo}
                  className="rounded-full bg-zinc-100 px-8 text-zinc-950 hover:bg-white"
                >
                  <Square className="h-4 w-4" />
                  Finalizar e Enviar Vídeo
                </Button>
              )}
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PreencherRelatorioPublicPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        </div>
      }
    >
      <PreencherRelatorioContent />
    </Suspense>
  );
}
