"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  FileText,
  ArrowLeft,
  Loader2,
  MapPin,
  ExternalLink,
  Copy,
  Link2,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  ShieldCheck,
  Star,
  Video,
  Camera,
  X,
  Coins,
  FileDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  ORIGEM_FINALIZACAO_OPCOES,
  DUPLA_VALIDACAO_OPCOES,
} from "@/constants/relatorio-campo-schema";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import { usePagamentos } from "@/hooks/use-pagamentos";
import { PagamentoFormFields } from "@/components/pagamentos/pagamento-form-fields";
import { PagamentosPanel } from "@/components/pagamentos/pagamentos-panel";
import { PAGAMENTO_ORIGENS } from "@/lib/pagamentos";

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

export default function RelatorioDetalhePage() {
  const params = useParams();
  const id = String(params?.id || "");
  const { apiFetch } = useApiAuth();

  const [relatorio, setRelatorio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generatedLink, setGeneratedLink] = useState("");
  const [generatingLink, setGeneratingLink] = useState(false);

  // Lightbox de foto
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState("");

  useEscapeToClose(Boolean(zoomPhotoUrl), () => setZoomPhotoUrl(""));

  // Estado de download do PDF
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Sheet de Finalização Interna
  const [sheetOpen, setSheetOpen] = useState(false);
  const [origem, setOrigem] = useState("Odeen");
  const [duplaValidacao, setDuplaValidacao] = useState([]);
  const [houveAlteracoes, setHouveAlteracoes] = useState(false);
  const [alteracoes, setAlteracoes] = useState("");
  const [nota, setNota] = useState(5);
  const [observacoes, setObservacoes] = useState("");
  const [melhorias, setMelhorias] = useState("");
  const [submittingFin, setSubmittingFin] = useState(false);

  // Hook reutilizável de pagamentos (usado obrigatoriamente na finalização interna)
  const pagamentoHook = usePagamentos({
    origem: PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO,
    referenciaId: id,
    enabled: Boolean(id && relatorio?.status === "campoPreenchido"),
    statusKey: relatorio?.status || "",
    defaultApoioId: relatorio?.dadosBasicos?.prestadorId || "",
    autoLoadApoios: sheetOpen,
  });

  const carregarRelatorio = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(id)}`,
        { method: "GET", cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar relatório", {
          description: data.error || "Relatório não encontrado.",
        });
        return;
      }
      setRelatorio(data.relatorio);
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, id]);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    async function initialFetch() {
      try {
        const res = await apiFetch(
          `/api/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(
            id
          )}`,
          { method: "GET", cache: "no-store" }
        );
        const data = await res.json();
        if (!isMounted) return;
        if (!res.ok) {
          toast.error("Erro ao carregar relatório", {
            description: data.error || "Relatório não encontrado.",
          });
          setLoading(false);
          return;
        }
        setRelatorio(data.relatorio);
      } catch {
        if (isMounted) toast.error("Falha de conexão");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, id]);

  const handleGerarNovoLink = async () => {
    setGeneratingLink(true);
    try {
      const res = await apiFetch(
        `/api/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "renovar_token" }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao gerar link", { description: data.error });
        return;
      }
      const url = `${window.location.origin}/public/telecom/relatorios/preencher?id=${encodeURIComponent(
        id
      )}&token=${encodeURIComponent(data.rawToken)}`;
      setGeneratedLink(url);
      navigator.clipboard?.writeText(url);
      toast.success("Novo link gerado e copiado!");
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setGeneratingLink(false);
    }
  };

  const toggleDuplaValidacao = (item) => {
    setDuplaValidacao((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleBaixarPdf = async () => {
    if (!id || relatorio?.status !== "Concluido" || downloadingPdf) return;

    setDownloadingPdf(true);
    try {
      const res = await apiFetch(
        `/api/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(id)}/pdf`,
        { method: "GET", cache: "no-store" }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        toast.error("Erro ao gerar PDF", {
          description: errData.error || "Não foi possível gerar o arquivo PDF.",
        });
        return;
      }

      const arrayBuffer = await res.arrayBuffer();
      const disposition = res.headers.get("content-disposition") || "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const fallbackMsan = String(relatorio?.dadosBasicos?.codigoMsan || "SN")
        .trim()
        .replace(/[^a-zA-Z0-9-_]/g, "_") || "SN";
      const fallbackDate = new Date()
        .toLocaleDateString("pt-BR")
        .replace(/\//g, "-");
      const filename = filenameMatch?.[1] || `RSC_${fallbackMsan}_${fallbackDate}.pdf`;

      const blob = new Blob([arrayBuffer], { type: "application/pdf" });
      const blobUrl = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      toast.success("Relatório PDF gerado com sucesso!");
    } catch {
      toast.error("Falha de conexão ao gerar o PDF.");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleFinalizarInternamente = async (e) => {
    e.preventDefault();
    if (houveAlteracoes && !alteracoes.trim()) {
      toast.error("Descreva as alterações", {
        description: "Informe quais alterações ocorreram.",
      });
      return;
    }

    if (pagamentoHook.uploadingNf) {
      toast.error("Aguarde o upload da Nota Fiscal finalizar.");
      return;
    }

    const pagValidation = pagamentoHook.validateAndBuildPayload();
    if (!pagValidation.ok) {
      toast.error("Pagamento obrigatório para concluir", {
        description: pagValidation.firstError,
      });
      return;
    }

    setSubmittingFin(true);
    try {
      const res = await apiFetch(
        `/api/inteligencia/telecom/manutencao/relatorios/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "finalizar_internamente",
            finalizacaoInterna: {
              origem,
              duplaValidacao,
              houveAlteracoes,
              "alterações": houveAlteracoes ? alteracoes.trim() : "",
              nota,
              observacoes: observacoes.trim(),
              melhorias: melhorias.trim(),
            },
            pagamento: pagValidation.payload,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        if (data?.field) {
          pagamentoHook.setFieldErrors((prev) => ({
            ...prev,
            [data.field]: data.error || "Campo inválido.",
          }));
        }
        toast.error("Erro ao finalizar", { description: data.error });
        return;
      }
      setRelatorio(data.relatorio);
      pagamentoHook.resetDraft();
      setSheetOpen(false);
      toast.success("Relatório concluído e pagamento solicitado com sucesso!");
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setSubmittingFin(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-28 text-zinc-500 gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        <span className="text-xs">Carregando relatório...</span>
      </div>
    );
  }

  if (!relatorio) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-center space-y-4">
        <p className="text-sm text-zinc-500">Relatório não encontrado.</p>
        <Link href="/inteligencia/telecom/manutencao/relatorios">
          <Button variant="outline">Voltar para lista</Button>
        </Link>
      </div>
    );
  }

  const db = relatorio.dadosBasicos || {};
  const campo = relatorio.preenchimentoCampo;
  const fin = relatorio.finalizacaoInterna;
  const schema = relatorio.schema || [];

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-manutencao-detalhe-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/inteligencia/telecom/manutencao/relatorios"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Relatórios
            </Link>
            <span className="text-zinc-400">&bull;</span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                relatorio.status === "Concluido"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : relatorio.status === "campoPreenchido"
                  ? "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
              )}
            >
              {relatorio.status === "Concluido" ? (
                <>
                  <CheckCircle2 className="h-3 w-3" /> Concluído
                </>
              ) : relatorio.status === "campoPreenchido" ? (
                <>
                  <ClipboardCheck className="h-3 w-3" /> Campo Preenchido
                </>
              ) : (
                <>
                  <Clock className="h-3 w-3" /> Pendente (Campo)
                </>
              )}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <FileText className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            {db.siteNome || "Relatório"} — {db.tipoServico}
          </h1>
          <p className="text-xs text-zinc-500">
            Criado em {formatDataHora(relatorio.criadoEm)} por{" "}
            <strong>{relatorio.criadoPorNome || "—"}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {relatorio.status === "Pendente" && (
            <Button
              type="button"
              data-tour="telecom-manutencao-detalhe-link"
              variant="outline"
              disabled={generatingLink}
              onClick={handleGerarNovoLink}
              className="border-blue-500/30 text-blue-600 dark:text-blue-400"
            >
              {generatingLink ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Gerar Link de Campo
            </Button>
          )}

          {relatorio.status === "campoPreenchido" && (
            <Button
              type="button"
              data-tour="telecom-manutencao-detalhe-finalizar"
              onClick={() => setSheetOpen(true)}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              <ShieldCheck className="h-4 w-4" />
              Finalizar Internamente
            </Button>
          )}

          {relatorio.status === "Concluido" && (
            <Button
              type="button"
              data-tour="telecom-manutencao-detalhe-pdf"
              disabled={downloadingPdf}
              onClick={handleBaixarPdf}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {downloadingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              Baixar PDF
            </Button>
          )}
        </div>
      </motion.div>

      {/* Banner de Link Gerado */}
      {generatedLink && relatorio.status === "Pendente" && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Link público de preenchimento ativo:
            </p>
            <p className="font-mono text-xs truncate text-zinc-700 dark:text-zinc-300">
              {generatedLink}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              navigator.clipboard?.writeText(generatedLink);
              toast.success("Link copiado!");
            }}
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar
          </Button>
        </div>
      )}

      {/* 1. Dados Básicos */}
      <Card
        data-tour="telecom-manutencao-detalhe-basicos"
        className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
      >
        <CardHeader className="pb-3">
          <h2 className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
            Dados Básicos da Abertura
          </h2>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-zinc-500 block">Site</span>
            <strong className="text-sm">{db.siteNome || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Cliente</span>
            <strong>{relatorio.clienteNome || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">MSAN / Qtd</span>
            <strong className="font-mono text-blue-600 dark:text-blue-400">
              {db.codigoMsan || "—"} ({db.qtdMsan}x)
            </strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Prestador</span>
            <strong>{db.prestadorNome || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Detentora</span>
            <strong>{db.detentoraSite || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Tipo de Serviço</span>
            <strong>{db.tipoServico || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Sub-Status</span>
            <strong>{db.subStatus || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Gabinete / Rede</span>
            <strong>
              {db.tipoGabinete} • {db.tipoRede}
            </strong>
          </div>
          <div>
            <span className="text-zinc-500 block">CA / Alterações</span>
            <strong>
              {db.caUtilizado || "Sem CA"} • {db["houveAlterações"] || "—"}
            </strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Gradil / Grade GPON</span>
            <strong>
              Gradil: {db.contemGradil ? "Sim" : "Não"} • GPON:{" "}
              {db.gradeGpon ? "Sim" : "Não"}
            </strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Data Início</span>
            <strong>{formatDataHora(db.dataInicio)}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Data Fotos</span>
            <strong>{formatDataHora(db.dataFotos)}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Data Fim</span>
            <strong>{formatDataHora(db.dataFim)}</strong>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="text-zinc-500 block">Endereço</span>
            <strong>{db.enderecoSite || "—"}</strong>
          </div>
          <div>
            <span className="text-zinc-500 block">Localização</span>
            {db.linkMaps ? (
              <a
                href={db.linkMaps}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" />
                Abrir no Google Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <span>—</span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Preenchimento de Campo */}
      {campo && (
        <Card
          data-tour="telecom-manutencao-detalhe-campo"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
        >
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Preenchimento de Campo
              </h2>
              <p className="text-xs text-zinc-500">
                Enviado em {formatDataHora(campo.preenchidoEm)} via{" "}
                <strong>{campo.dispositivoModo || "campo"}</strong>
                {campo.localizacaoCapturada?.enderecoExtenso &&
                  ` • ${campo.localizacaoCapturada.enderecoExtenso}`}
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {schema.map((fase) => {
              const respFase = campo.fases?.[fase.id] || {};
              return (
                <div
                  key={fase.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-4"
                >
                  <h3 className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                    {fase.titulo}
                  </h3>

                  <div className="space-y-4">
                    {(fase.campos || []).map((c) => {
                      const val = respFase[c.id];
                      if (c.tipo === "checklist_buttons") {
                        const itens = Array.isArray(val) ? val : [];
                        return (
                          <div key={c.id} className="space-y-2">
                            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                              {c.label}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {itens.length > 0 ? (
                                itens.map((it) => (
                                  <span
                                    key={it}
                                    className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400"
                                  >
                                    {it}
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-zinc-400">
                                  Nenhum item marcado
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }

                      if (c.tipo === "textarea") {
                        return (
                          <div key={c.id} className="space-y-1">
                            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                              {c.label}
                            </p>
                            <p className="text-xs rounded-lg bg-zinc-50 dark:bg-zinc-900 p-3 border border-zinc-200 dark:border-zinc-800">
                              {val || "Sem observações."}
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={c.id}
                          className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-3 space-y-2.5 bg-zinc-50/40 dark:bg-zinc-900/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {c.label}
                            </span>
                            {typeof val?.possui === "boolean" && (
                              <span
                                className={cn(
                                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                  val.possui
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                                )}
                              >
                                {val.possui ? "Sim" : "Não"}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-4">
                            {val?.foto?.url && (
                              <div className="space-y-1">
                                <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                                  <Camera className="h-3 w-3" /> Foto registrada
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setZoomPhotoUrl(val.foto.url)}
                                  className="block overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 cursor-pointer"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={val.foto.url}
                                    alt={c.label}
                                    className="h-36 w-48 object-cover hover:scale-105 transition-transform"
                                  />
                                </button>
                              </div>
                            )}

                            {val?.video?.url && (
                              <div className="space-y-1">
                                <span className="text-[11px] text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1">
                                  <Video className="h-3 w-3" /> Vídeo da
                                  Interligação
                                </span>
                                <video
                                  src={val.video.url}
                                  controls
                                  className="h-36 w-64 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-black"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 3. Finalização Interna (quando Concluido) */}
      {fin && (
        <Card
          data-tour="telecom-manutencao-detalhe-finalizacao"
          className="border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-950/10"
        >
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                Finalização Interna
              </h2>
              <p className="text-xs text-zinc-500">
                Concluído por <strong>{fin.finalizadoPor || "—"}</strong> em{" "}
                {formatDataHora(fin.finalizadoEm)}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white">
              <Star className="h-3.5 w-3.5" />
              Nota: {fin.nota}/10
            </span>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-zinc-500 block">Origem</span>
              <strong className="text-sm">{fin.origem}</strong>
            </div>
            <div>
              <span className="text-zinc-500 block">Houve Alterações?</span>
              <strong className="text-sm">
                {fin.houveAlteracoes ? "Sim" : "Não"}
              </strong>
            </div>
            {fin.duplaValidacao?.length > 0 && (
              <div className="md:col-span-2 space-y-1">
                <span className="text-zinc-500 block">Dupla Validação</span>
                <div className="flex flex-wrap gap-1.5">
                  {fin.duplaValidacao.map((dv) => (
                    <span
                      key={dv}
                      className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-semibold text-blue-600 dark:text-blue-400"
                    >
                      {dv}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {fin.houveAlteracoes && fin["alterações"] && (
              <div className="md:col-span-2">
                <span className="text-zinc-500 block">Alterações Realizadas</span>
                <p className="mt-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                  {fin["alterações"]}
                </p>
              </div>
            )}
            {fin.observacoes && (
              <div>
                <span className="text-zinc-500 block">Observações</span>
                <p className="mt-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                  {fin.observacoes}
                </p>
              </div>
            )}
            {fin.melhorias && (
              <div>
                <span className="text-zinc-500 block">Melhorias</span>
                <p className="mt-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3">
                  {fin.melhorias}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. Pagamento Registrado na Finalização (quando Concluido) */}
      {relatorio.status === "Concluido" && (
        <PagamentosPanel
          key={relatorio.id}
          origem={PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO}
          referenciaId={relatorio.id}
          statusKey={relatorio.status}
          readOnly
          title="Pagamento do Relatório de Manutenção"
        />
      )}

      {/* Sheet de Finalização Interna */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          onClose={() => setSheetOpen(false)}
          className="w-full sm:max-w-3xl lg:w-[min(92vw,58rem)] lg:max-w-4xl"
        >
          <form onSubmit={handleFinalizarInternamente} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Finalizar Relatório Internamente
              </SheetTitle>
              <SheetDescription>
                Valide os dados recebidos de campo, atribua a nota e informe o
                pagamento obrigatório (limite de 1 por relatório) para concluir.
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              <div className="space-y-1.5">
                <Label>Origem *</Label>
                <SearchableSelect
                  value={origem}
                  onValueChange={setOrigem}
                  options={ORIGEM_FINALIZACAO_OPCOES}
                />
              </div>

              <div className="space-y-2">
                <Label>Dupla Validação (selecione os itens aplicáveis)</Label>
                <div className="flex flex-wrap gap-2">
                  {DUPLA_VALIDACAO_OPCOES.map((item) => {
                    const selected = duplaValidacao.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleDuplaValidacao(item)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                          selected
                            ? "border-blue-500 bg-blue-600 text-white"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                        )}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Houve Alterações? *</Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setHouveAlteracoes(true)}
                    className={cn(
                      "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                      houveAlteracoes
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
                    )}
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setHouveAlteracoes(false)}
                    className={cn(
                      "rounded-lg border py-2.5 text-xs font-semibold cursor-pointer",
                      !houveAlteracoes
                        ? "border-blue-500 bg-blue-600 text-white"
                        : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
                    )}
                  >
                    Não
                  </button>
                </div>
              </div>

              {houveAlteracoes && (
                <div className="space-y-1.5">
                  <Label htmlFor="fin-alteracoes">Quais alterações? *</Label>
                  <textarea
                    id="fin-alteracoes"
                    rows={3}
                    value={alteracoes}
                    onChange={(e) => setAlteracoes(e.target.value)}
                    placeholder="Descreva as alterações realizadas..."
                    className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                    required
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="fin-nota">Nota do Serviço (0 a 10)</Label>
                  <span className="rounded-md bg-blue-600 px-2.5 py-0.5 text-xs font-bold text-white">
                    {nota}
                  </span>
                </div>
                <input
                  id="fin-nota"
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={nota}
                  onChange={(e) => setNota(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
                  <span>0</span>
                  <span>5</span>
                  <span>10</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-obs">Observações</Label>
                <textarea
                  id="fin-obs"
                  rows={3}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Observações internas..."
                  className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fin-melhorias">Melhorias</Label>
                <textarea
                  id="fin-melhorias"
                  rows={3}
                  value={melhorias}
                  onChange={(e) => setMelhorias(e.target.value)}
                  placeholder="Pontos de melhoria identificados..."
                  className="w-full rounded-md border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-800"
                />
              </div>

              {/* Etapa obrigatória de Pagamento na Finalização */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.03] dark:bg-emerald-950/10 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/20 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Solicitação de Pagamento
                    </h3>
                  </div>
                  <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Obrigatório • 1 por relatório
                  </span>
                </div>

                <PagamentoFormFields
                  origem={PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO}
                  draft={pagamentoHook.draft}
                  setField={pagamentoHook.setField}
                  fieldErrors={pagamentoHook.fieldErrors}
                  apoios={pagamentoHook.apoios}
                  loadingApoios={pagamentoHook.loadingApoios}
                  apoiosError={pagamentoHook.apoiosError}
                  onLoadApoios={pagamentoHook.loadApoios}
                  selectedApoio={pagamentoHook.selectedApoio}
                  uploadingNf={pagamentoHook.uploadingNf}
                  onUploadNf={pagamentoHook.uploadNotaFiscal}
                  onClearNf={pagamentoHook.clearNotaFiscal}
                  contexto={pagamentoHook.contexto}
                  ratingConfig={pagamentoHook.ratingConfig}
                  loadingContexto={pagamentoHook.loading}
                  onSetAvaliacaoNota={pagamentoHook.setAvaliacaoNota}
                  disabled={submittingFin}
                  idPrefix="fin-pag"
                />
              </div>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
                disabled={submittingFin || pagamentoHook.uploadingNf}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={
                  submittingFin ||
                  pagamentoHook.uploadingNf ||
                  Boolean(
                    pagamentoHook.ratingConfig &&
                      pagamentoHook.ratingConfig.required !== false &&
                      !pagamentoHook.ratingConfig.configured
                  )
                }
                title={
                  pagamentoHook.ratingConfig &&
                  pagamentoHook.ratingConfig.required !== false &&
                  !pagamentoHook.ratingConfig.configured
                    ? "Configure as 5 perguntas desta UEN em Recrutamento > Rating para liberar a conclusão."
                    : undefined
                }
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submittingFin && <Loader2 className="h-4 w-4 animate-spin" />}
                Concluir e Solicitar Pagamento
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Modal de Zoom da Foto */}
      <AnimatePresence>
        {zoomPhotoUrl && (
          <div
            onClick={() => setZoomPhotoUrl("")}
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          >
            <button
              type="button"
              onClick={() => setZoomPhotoUrl("")}
              className="fixed top-6 right-6 rounded-full bg-zinc-900 p-2 text-white hover:bg-zinc-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomPhotoUrl}
              alt="Visualização ampliada"
              className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
