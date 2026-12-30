"use client";

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  FilePlus2,
  ArrowLeft,
  Loader2,
  MapPin,
  ExternalLink,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  Copy,
  CheckCircle2,
  Link2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  HOUVE_ALTERACOES_OPCOES,
  TIPOS_GABINETE_OPCOES,
  TIPOS_REDE_OPCOES,
  TIPOS_SERVICO_RELATORIO_OPCOES,
  SUB_STATUS_RELATORIO_OPCOES,
} from "@/constants/relatorio-campo-schema";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const API_ENDPOINT = "/api/inteligencia/telecom/manutencao/relatorios";

const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const DIAS_SEMANA_PT = ["D", "S", "T", "Q", "Q", "S", "S"];

function getNowLocalIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
}

function DateTimePicker({ value, onChange, id }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const parsedDate = useMemo(() => {
    if (value) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  }, [value]);

  const [viewYear, setViewYear] = useState(() => parsedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsedDate.getMonth());

  useEscapeToClose(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const commitDate = (d) => {
    const offset = d.getTimezoneOffset() * 60000;
    onChange(new Date(d.getTime() - offset).toISOString().slice(0, 16));
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const display = `${String(parsedDate.getDate()).padStart(2, "0")}/${String(
    parsedDate.getMonth() + 1
  ).padStart(2, "0")}/${parsedDate.getFullYear()} • ${String(
    parsedDate.getHours()
  ).padStart(2, "0")}:${String(parsedDate.getMinutes()).padStart(2, "0")}`;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        onClick={() => {
          if (!open) {
            setViewYear(parsedDate.getFullYear());
            setViewMonth(parsedDate.getMonth());
          }
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 shadow-xs transition-all hover:border-blue-500/50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 cursor-pointer",
          open && "ring-2 ring-blue-500/40 border-blue-500"
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-mono">{display}</span>
        </span>
        <Clock className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 z-50 mt-2 w-72 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 0) {
                    setViewMonth(11);
                    setViewYear((y) => y - 1);
                  } else setViewMonth((m) => m - 1);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold">
                {MESES_PT[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (viewMonth === 11) {
                    setViewMonth(0);
                    setViewYear((y) => y + 1);
                  } else setViewMonth((m) => m + 1);
                }}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center mb-1">
              {DIAS_SEMANA_PT.map((d, i) => (
                <span key={i} className="text-[10px] font-semibold text-zinc-400 py-1">
                  {d}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`e-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const isSelected =
                  parsedDate.getFullYear() === viewYear &&
                  parsedDate.getMonth() === viewMonth &&
                  parsedDate.getDate() === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      const next = new Date(parsedDate);
                      next.setFullYear(viewYear, viewMonth, day);
                      commitDate(next);
                    }}
                    className={cn(
                      "h-8 w-full rounded-lg text-xs font-medium transition-colors cursor-pointer",
                      isSelected
                        ? "bg-blue-600 text-white font-semibold"
                        : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={String(parsedDate.getHours()).padStart(2, "0")}
                  onChange={(e) => {
                    const h = Number.parseInt(e.target.value, 10);
                    if (!Number.isFinite(h)) return;
                    const next = new Date(parsedDate);
                    next.setHours(Math.max(0, Math.min(23, h)));
                    commitDate(next);
                  }}
                  className="w-12 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-center font-mono text-xs font-semibold"
                />
                <span className="text-xs font-bold text-zinc-400">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={String(parsedDate.getMinutes()).padStart(2, "0")}
                  onChange={(e) => {
                    const m = Number.parseInt(e.target.value, 10);
                    if (!Number.isFinite(m)) return;
                    const next = new Date(parsedDate);
                    next.setMinutes(Math.max(0, Math.min(59, m)));
                    commitDate(next);
                  }}
                  className="w-12 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-center font-mono text-xs font-semibold"
                />
              </div>
              <Button
                type="button"
                size="xs"
                onClick={() => setOpen(false)}
                className="bg-blue-600 text-white hover:bg-blue-700 text-[11px]"
              >
                OK
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SwitchControl({ checked, onChange, label, description }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer",
        checked
          ? "border-blue-500/40 bg-blue-500/10"
          : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40"
      )}
    >
      <div>
        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {label}
        </p>
        {description && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? "bg-blue-600" : "bg-zinc-300 dark:bg-zinc-700"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5"
          )}
        />
      </span>
    </button>
  );
}

export default function NovoRelatorioManutencaoPage() {
  const router = useRouter();
  const { apiFetch } = useApiAuth();

  // Auxiliares sob demanda
  const [sitesAux, setSitesAux] = useState([]);
  const [prestadoresAux, setPrestadoresAux] = useState([]);
  const [loadingSites, setLoadingSites] = useState(false);
  const [loadingPrestadores, setLoadingPrestadores] = useState(false);

  // Campos de dadosBasicos
  const [siteId, setSiteId] = useState("");
  const [prestadorId, setPrestadorId] = useState("");
  const [caUtilizado, setCaUtilizado] = useState("");
  const [qtdMsan, setQtdMsan] = useState("1");
  const [contemGradil, setContemGradil] = useState(false);
  const [gradeGpon, setGradeGpon] = useState(false);
  const [houveAlteracoes, setHouveAlteracoes] = useState("Não");
  const [tipoGabinete, setTipoGabinete] = useState("Gabinete Simples");
  const [tipoRede, setTipoRede] = useState("Greenfield");
  const [tipoServico, setTipoServico] = useState("Manutenção Preventiva");
  const [subStatus, setSubStatus] = useState("Limpeza");
  const [dataInicio, setDataInicio] = useState(getNowLocalIso);
  const [dataFotos, setDataFotos] = useState(getNowLocalIso);
  const [dataFim, setDataFim] = useState(getNowLocalIso);

  const [submitting, setSubmitting] = useState(false);
  const [createdInfo, setCreatedInfo] = useState(null);

  useEscapeToClose(Boolean(createdInfo), () => setCreatedInfo(null));

  const fetchSitesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || sitesAux.length > 0) return;
      setLoadingSites(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=sites`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) setSitesAux(d.sites || []);
      } catch {
        toast.error("Erro ao carregar sites");
      } finally {
        setLoadingSites(false);
      }
    },
    [apiFetch, sitesAux.length]
  );

  const fetchPrestadoresOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || prestadoresAux.length > 0) return;
      setLoadingPrestadores(true);
      try {
        const res = await apiFetch(`${API_ENDPOINT}?scope=prestadores`, {
          method: "GET",
          cache: "no-store",
        });
        const d = await res.json();
        if (res.ok) setPrestadoresAux(d.prestadores || []);
      } catch {
        toast.error("Erro ao carregar prestadores");
      } finally {
        setLoadingPrestadores(false);
      }
    },
    [apiFetch, prestadoresAux.length]
  );

  const selectedSite = useMemo(
    () => sitesAux.find((s) => s.id === siteId) || null,
    [sitesAux, siteId]
  );

  const selectedPrestador = useMemo(
    () => prestadoresAux.find((p) => p.id === prestadorId) || null,
    [prestadoresAux, prestadorId]
  );

  const siteOptions = useMemo(
    () =>
      sitesAux.map((s) => ({
        value: s.id,
        label: s.nome,
        description: [s.clienteNome, s.msan, s.uf, s.endereco]
          .filter(Boolean)
          .join(" • "),
      })),
    [sitesAux]
  );

  const prestadorOptions = useMemo(
    () =>
      prestadoresAux.map((p) => ({
        value: p.id,
        label: p.nome,
        description: p.documento ? `Doc: ${p.documento}` : undefined,
      })),
    [prestadoresAux]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!siteId) {
      toast.error("Site obrigatório", { description: "Selecione um site." });
      return;
    }
    if (selectedSite && !selectedSite.clienteId) {
      toast.error("Site sem cliente vinculado", {
        description:
          "O site selecionado não possui cliente cadastrado. Vincule um cliente ao site antes de criar o relatório.",
      });
      return;
    }
    if (!prestadorId) {
      toast.error("Prestador obrigatório", {
        description: "Selecione o prestador da coleção tecnicos_internos.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        clienteId: selectedSite?.clienteId || "",
        clienteNome: selectedSite?.clienteNome || "",
        dadosBasicos: {
          siteId,
          prestadorId,
          prestadorNome: selectedPrestador?.nome || "",
          caUtilizado: caUtilizado.trim(),
          contemGradil,
          gradeGpon,
          "houveAlterações": houveAlteracoes,
          qtdMsan: Number.parseInt(qtdMsan, 10) || 0,
          tipoGabinete,
          tipoRede,
          tipoServico,
          subStatus,
          dataInicio: new Date(dataInicio).toISOString(),
          dataFotos: new Date(dataFotos).toISOString(),
          dataFim: new Date(dataFim).toISOString(),
        },
      };

      const res = await apiFetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Erro ao criar relatório", {
          description: data.error || "Verifique os campos preenchidos.",
        });
        return;
      }

      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const publicUrl = `${origin}/public/telecom/relatorios/preencher?id=${encodeURIComponent(
        data.relatorio.id
      )}&token=${encodeURIComponent(data.rawToken)}`;

      setCreatedInfo({
        id: data.relatorio.id,
        siteNome: data.relatorio.dadosBasicos?.siteNome || "",
        publicUrl,
      });
      toast.success("Relatório criado com sucesso!");
    } catch {
      toast.error("Falha de conexão ao salvar relatório.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-manutencao-novo-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Manutenção</span>
            <span>&bull;</span>
            <span>Novo Relatório</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <FilePlus2 className="h-5 w-5" />
            </span>
            Novo Relatório de Manutenção
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Configure os dados básicos e gere o link seguro criptografado para o
            técnico de campo preencher.
          </p>
        </div>

        <Link href="/inteligencia/telecom/manutencao/relatorios">
          <Button type="button" variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </Button>
        </Link>
      </motion.div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Site e Prestador */}
        <Card
          data-tour="telecom-manutencao-novo-site"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
        >
          <CardHeader className="pb-3">
            <h2 className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              1. Site e Prestador Responsável
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Site *</Label>
                <SearchableSelect
                  value={siteId}
                  onValueChange={setSiteId}
                  options={siteOptions}
                  loading={loadingSites}
                  onOpenChange={fetchSitesOnOpen}
                  placeholder="Selecione o site..."
                  searchPlaceholder="Buscar site, MSAN ou endereço..."
                  emptyMessage="Nenhum site encontrado."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Prestador (Técnicos Internos) *</Label>
                <SearchableSelect
                  value={prestadorId}
                  onValueChange={setPrestadorId}
                  options={prestadorOptions}
                  loading={loadingPrestadores}
                  onOpenChange={fetchPrestadoresOnOpen}
                  placeholder="Selecione o prestador..."
                  searchPlaceholder="Buscar prestador..."
                  emptyMessage="Nenhum técnico encontrado em tecnicos_internos."
                />
              </div>
            </div>

            {selectedSite && (
              <div className="space-y-3">
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 text-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <span className="text-zinc-500 block">Site Nome</span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {selectedSite.nome}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">Cliente</span>
                    <strong
                      className={cn(
                        selectedSite.clienteId
                          ? "text-zinc-900 dark:text-zinc-100"
                          : "text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {selectedSite.clienteNome ||
                        (selectedSite.clienteId
                          ? selectedSite.clienteId
                          : "Sem cliente vinculado")}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">Código MSAN</span>
                    <strong className="font-mono text-blue-600 dark:text-blue-400">
                      {selectedSite.msan || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">Detentora</span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {selectedSite.detentora || "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 block">Google Maps</span>
                    {selectedSite.linkMaps ? (
                      <a
                        href={selectedSite.linkMaps}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <MapPin className="h-3 w-3" />
                        Abrir Mapa
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span>Sem coordenadas</span>
                    )}
                  </div>
                  <div className="sm:col-span-2 lg:col-span-5">
                    <span className="text-zinc-500 block">Endereço do Site</span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {selectedSite.endereco || "—"}
                    </strong>
                  </div>
                </div>

                {!selectedSite.clienteId && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Site sem cliente vinculado
                      </p>
                      <p className="text-[11px] opacity-90">
                        Não é possível criar um relatório para este site enquanto
                        não houver um cliente associado ao seu cadastro em Sites
                        Odeen.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Classificação Técnica */}
        <Card
          data-tour="telecom-manutencao-novo-tecnicos"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
        >
          <CardHeader className="pb-3">
            <h2 className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              2. Dados Técnicos e Escopo do Serviço
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Tipo de Serviço *</Label>
                <SearchableSelect
                  value={tipoServico}
                  onValueChange={setTipoServico}
                  options={TIPOS_SERVICO_RELATORIO_OPCOES}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Sub-Status *</Label>
                <SearchableSelect
                  value={subStatus}
                  onValueChange={setSubStatus}
                  options={SUB_STATUS_RELATORIO_OPCOES}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tipo de Gabinete *</Label>
                <SearchableSelect
                  value={tipoGabinete}
                  onValueChange={setTipoGabinete}
                  options={TIPOS_GABINETE_OPCOES}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tipo de Rede *</Label>
                <SearchableSelect
                  value={tipoRede}
                  onValueChange={setTipoRede}
                  options={TIPOS_REDE_OPCOES}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Houve Alterações? *</Label>
                <SearchableSelect
                  value={houveAlteracoes}
                  onValueChange={setHouveAlteracoes}
                  options={HOUVE_ALTERACOES_OPCOES}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rel-qtd-msan">Quantidade de MSAN *</Label>
                <Input
                  id="rel-qtd-msan"
                  type="number"
                  min={0}
                  value={qtdMsan}
                  onChange={(e) => setQtdMsan(e.target.value)}
                  className="h-10"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="rel-ca">CA Utilizado</Label>
                <Input
                  id="rel-ca"
                  value={caUtilizado}
                  onChange={(e) => setCaUtilizado(e.target.value)}
                  placeholder="Informe o CA utilizado..."
                  className="h-10"
                />
              </div>

              <SwitchControl
                checked={contemGradil}
                onChange={setContemGradil}
                label="Contém Gradil"
                description="O site possui gradil de proteção"
              />

              <SwitchControl
                checked={gradeGpon}
                onChange={setGradeGpon}
                label="Grade GPON"
                description="Possui grade GPON instalada"
              />
            </div>
          </CardContent>
        </Card>

        {/* Datas */}
        <Card
          data-tour="telecom-manutencao-novo-datas"
          className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950"
        >
          <CardHeader className="pb-3">
            <h2 className="text-sm font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              3. Cronograma do Atendimento
            </h2>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="rel-dt-ini">Data de Início *</Label>
                <DateTimePicker
                  id="rel-dt-ini"
                  value={dataInicio}
                  onChange={setDataInicio}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rel-dt-fotos">Data das Fotos *</Label>
                <DateTimePicker
                  id="rel-dt-fotos"
                  value={dataFotos}
                  onChange={setDataFotos}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rel-dt-fim">Data de Fim *</Label>
                <DateTimePicker
                  id="rel-dt-fim"
                  value={dataFim}
                  onChange={setDataFim}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Link href="/inteligencia/telecom/manutencao/relatorios">
            <Button type="button" variant="outline" disabled={submitting}>
              Cancelar
            </Button>
          </Link>
          <Button
            type="submit"
            data-tour="telecom-manutencao-novo-submit"
            disabled={submitting}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Criar Relatório e Gerar Link
          </Button>
        </div>
      </form>

      {/* Modal com o Link Público Gerado */}
      <AnimatePresence>
        {createdInfo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    Relatório Criado (Status: Pendente)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Envie o link abaixo para o técnico de campo preencher sem
                    necessidade de login.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5" />
                  Link Único Criptografado
                </p>
                <p className="font-mono text-xs break-all text-zinc-800 dark:text-zinc-200">
                  {createdInfo.publicUrl}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdInfo.publicUrl);
                    toast.success("Link copiado para a área de transferência!");
                  }}
                  className="w-full text-xs"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copiar Link de Campo
                </Button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/inteligencia/telecom/manutencao/relatorios/${createdInfo.id}`
                    )
                  }
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  Ir para o Relatório
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
