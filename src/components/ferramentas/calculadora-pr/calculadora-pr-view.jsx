"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Eraser,
  Gauge,
  Loader2,
  MoonStar,
  RefreshCw,
  Route,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DateTimeCalendarPicker } from "@/components/ui/datetime-calendar-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { formatDateBr, parseDateParts } from "@/lib/escalas-utils";
import { formatReaisBrl } from "@/lib/pagamentos";
import {
  MODO_HORA_EXCEDENTE,
  addDaysToDateKey,
  buildMemoriaCalculoTexto,
  calcularProntaResposta,
  formatNumeroPtBr,
  formatWeekdayDateTimeBr,
} from "@/lib/calculadora-pr";
import { cn } from "@/lib/utils";

async function fetchValoresConfigurados(apiFetch) {
  const response = await apiFetch("/api/ferramentas/calculadora-pr/valores", {
    method: "GET",
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data?.error || "Não foi possível carregar os valores configurados."
    );
  }

  return Array.isArray(data?.valores) ? data.valores : [];
}

export function CalculadoraPrView() {
  const { apiFetch } = useApiAuth();

  const [valores, setValores] = useState([]);
  const [loadingValores, setLoadingValores] = useState(true);
  const [erroCarga, setErroCarga] = useState("");

  // Entradas
  const [selectedValorId, setSelectedValorId] = useState("");
  const [inicioData, setInicioData] = useState("");
  const [inicioHora, setInicioHora] = useState("");
  const [fimData, setFimData] = useState("");
  const [fimHora, setFimHora] = useState("");
  const [kmInicialInput, setKmInicialInput] = useState("");
  const [kmFinalInput, setKmFinalInput] = useState("");
  const [modoHoraExcedente, setModoHoraExcedente] = useState(
    MODO_HORA_EXCEDENTE.PROPORCIONAL
  );

  const aplicarValoresCarregados = useCallback((lista) => {
    setValores(lista);
    setSelectedValorId((prev) => {
      if (prev && lista.some((item) => item.id === prev)) return prev;
      return lista.length === 1 ? lista[0].id : "";
    });
  }, []);

  const carregarValores = useCallback(
    async ({ showToast = false } = {}) => {
      setLoadingValores(true);
      setErroCarga("");
      try {
        const lista = await fetchValoresConfigurados(apiFetch);
        aplicarValoresCarregados(lista);

        if (showToast) {
          toast.success("Tabela atualizada", {
            description: `${lista.length} tipo(s) carregado(s).`,
          });
        }
      } catch (err) {
        const msg =
          err?.message ||
          "Falha de conexão ao consultar os valores configurados.";
        setErroCarga(msg);
        toast.error("Erro ao carregar valores", { description: msg });
      } finally {
        setLoadingValores(false);
      }
    },
    [apiFetch, aplicarValoresCarregados]
  );

  useEffect(() => {
    let isMounted = true;

    fetchValoresConfigurados(apiFetch)
      .then((result) => {
        if (!isMounted) return;
        setErroCarga("");
        aplicarValoresCarregados(result);
      })
      .catch((err) => {
        if (!isMounted) return;
        const msg =
          err?.message ||
          "Falha de conexão ao consultar os valores configurados.";
        setErroCarga(msg);
        toast.error("Erro ao carregar valores", { description: msg });
      })
      .finally(() => {
        if (isMounted) {
          setLoadingValores(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [apiFetch, aplicarValoresCarregados]);

  const tipoOptions = useMemo(() => {
    return valores.map((v) => ({
      value: v.id,
      label: v.tipo || "Sem nome",
      description: `${formatReaisBrl(v.valorFixo)} fixo • ${formatNumeroPtBr(
        v.franquiaHoras
      )}h / ${formatNumeroPtBr(v.franquiaKm)} km • +${formatReaisBrl(
        v.valorHoraAdicional
      )}/h`,
      icon: Zap,
    }));
  }, [valores]);

  const selectedValor = useMemo(
    () => valores.find((v) => v.id === selectedValorId) || null,
    [valores, selectedValorId]
  );

  const calculo = useMemo(
    () =>
      calcularProntaResposta({
        valorConfig: selectedValor,
        inicioData,
        inicioHora,
        fimData,
        fimHora,
        kmInicialInput,
        kmFinalInput,
        modoHoraExcedente,
      }),
    [
      selectedValor,
      inicioData,
      inicioHora,
      fimData,
      fimHora,
      kmInicialInput,
      kmFinalInput,
      modoHoraExcedente,
    ]
  );

  const odometer = calculo.odometer;
  const inicioDisplayInfo = useMemo(
    () => formatWeekdayDateTimeBr(inicioData, inicioHora),
    [inicioData, inicioHora]
  );
  const fimDisplayInfo = useMemo(
    () => formatWeekdayDateTimeBr(fimData, fimHora),
    [fimData, fimHora]
  );

  const hasInicioDate = Boolean(parseDateParts(inicioData));
  const hasFimDate = Boolean(parseDateParts(fimData));
  const hasAnyInput = Boolean(
    inicioData ||
      inicioHora ||
      fimData ||
      fimHora ||
      kmInicialInput ||
      kmFinalInput
  );

  const handleAdvanceFimOneDay = () => {
    const baseDate = hasFimDate ? fimData : hasInicioDate ? inicioData : "";
    if (!baseDate) return;
    const nextKey = addDaysToDateKey(baseDate, 1);
    if (nextKey) setFimData(nextKey);
  };

  const handleReset = () => {
    setInicioData("");
    setInicioHora("");
    setFimData("");
    setFimHora("");
    setKmInicialInput("");
    setKmFinalInput("");
    setModoHoraExcedente(MODO_HORA_EXCEDENTE.PROPORCIONAL);
    toast.info("Campos limpos");
  };

  const handleCopyResumo = async () => {
    if (calculo.status !== "ok") return;
    try {
      await navigator.clipboard.writeText(buildMemoriaCalculoTexto(calculo));
      toast.success("Resumo copiado");
    } catch {
      toast.error("Não foi possível copiar o resumo");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-8 space-y-5">
      {/* Cabeçalho */}
      <motion.div
        data-tour="calculadora-pr-cabecalho"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Ferramentas</span>
            <span>&bull;</span>
            <span>Calculadora PR</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2.5">
            <Calculator className="h-6 w-6 text-zinc-700 dark:text-zinc-300" />
            Calculadora de Pronta Resposta
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => carregarValores({ showToast: true })}
            disabled={loadingValores}
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", loadingValores && "animate-spin")}
            />
            Atualizar
          </Button>
        </div>
      </motion.div>

      {erroCarga && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {erroCarga}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => carregarValores({ showToast: true })}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Grid Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Parâmetros */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          className="lg:col-span-7"
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardContent className="p-5 space-y-5">
              {/* 1. Tipo de Acionamento */}
              <div data-tour="calculadora-pr-tipo" className="space-y-2">
                <Label htmlFor="calc-tipo-select" className="text-xs font-semibold">
                  Tipo de Acionamento <span className="text-red-500">*</span>
                </Label>

                {loadingValores && valores.length === 0 ? (
                  <div className="flex h-10 items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                    Carregando tipos configurados...
                  </div>
                ) : valores.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    Nenhum tipo cadastrado em Gerência &gt; Valores.
                  </div>
                ) : (
                  <SearchableSelect
                    id="calc-tipo-select"
                    value={selectedValorId}
                    onValueChange={setSelectedValorId}
                    options={tipoOptions}
                    loading={loadingValores}
                    icon={Zap}
                    placeholder="Selecione o tipo de acionamento..."
                    searchPlaceholder="Buscar tipo..."
                    emptyMessage="Nenhum tipo encontrado."
                    allowClear
                  />
                )}

                {selectedValor && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                      Fixo:{" "}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {formatReaisBrl(selectedValor.valorFixo)}
                      </strong>
                    </span>
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                      Franquia:{" "}
                      <strong className="text-zinc-900 dark:text-zinc-100">
                        {formatNumeroPtBr(selectedValor.franquiaHoras)}h /{" "}
                        {formatNumeroPtBr(selectedValor.franquiaKm)} km
                      </strong>
                    </span>
                    <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                      Adicionais:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        +{formatReaisBrl(selectedValor.valorHoraAdicional)}/h
                      </strong>{" "}
                      &bull;{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        +{formatReaisBrl(selectedValor.valorKmAdicional)}/km
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Período (Início e Fim) */}
              <div
                data-tour="calculadora-pr-periodo"
                className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-900"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between min-h-5">
                      <Label htmlFor="calc-inicio" className="text-xs font-semibold">
                        Início (Data e Hora){" "}
                        <span className="text-red-500">*</span>
                      </Label>
                    </div>
                    <DateTimeCalendarPicker
                      id="calc-inicio"
                      title="Data e hora de início"
                      placeholder="Selecionar início..."
                      dateValue={inicioData}
                      timeValue={inicioHora}
                      onChangeDate={setInicioData}
                      onChangeTime={setInicioHora}
                      align="left"
                    />
                    {inicioDisplayInfo && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {inicioDisplayInfo}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 min-h-5">
                      <Label htmlFor="calc-fim" className="text-xs font-semibold">
                        Fim (Data e Hora) <span className="text-red-500">*</span>
                      </Label>

                      {(hasInicioDate || hasFimDate) && (
                        <div className="flex items-center gap-1">
                          {hasInicioDate && !hasFimDate && (
                            <button
                              type="button"
                              onClick={() => setFimData(inicioData)}
                              className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              Mesmo dia
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleAdvanceFimOneDay}
                            className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer"
                            title="Avançar data final em +1 dia"
                          >
                            +1 dia
                          </button>
                        </div>
                      )}
                    </div>
                    <DateTimeCalendarPicker
                      id="calc-fim"
                      title="Data e hora de término"
                      placeholder="Selecionar término..."
                      dateValue={fimData}
                      timeValue={fimHora}
                      defaultMonthDate={inicioData}
                      onChangeDate={setFimData}
                      onChangeTime={setFimHora}
                      invalid={calculo.status === "invalid_range"}
                      align="right"
                    />
                    {fimDisplayInfo && (
                      <p
                        className={cn(
                          "text-[11px]",
                          calculo.status === "invalid_range"
                            ? "text-red-600 dark:text-red-400 font-medium"
                            : "text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        {fimDisplayInfo}
                      </p>
                    )}
                  </div>
                </div>

                {calculo.status === "invalid_range" && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      {calculo.message}
                    </span>
                    {calculo.suggestedNextDay && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setFimData(calculo.suggestedNextDay)}
                        className="h-7 shrink-0 border-red-500/40 bg-white text-red-700 hover:bg-red-50 dark:bg-zinc-950 dark:text-red-300"
                      >
                        <MoonStar className="h-3 w-3" />
                        +1 dia ({formatDateBr(calculo.suggestedNextDay)})
                      </Button>
                    )}
                  </div>
                )}

                {calculo.status === "ok" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/40 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatDateBr(calculo.periodo.inicioData)}{" "}
                        {calculo.periodo.inicioHora}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {formatDateBr(calculo.periodo.fimData)}{" "}
                        {calculo.periodo.fimHora}
                      </span>
                    </span>

                    <div className="flex items-center gap-2">
                      {calculo.periodo.atravessaDia && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                          <MoonStar className="h-3 w-3" />+
                          {calculo.periodo.diasCalendario}{" "}
                          {calculo.periodo.diasCalendario === 1
                            ? "dia"
                            : "dias"}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <Clock className="h-3 w-3" />
                        {calculo.tempo.totalLabel}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Odômetro (KM Inicial e KM Final) */}
              <div
                data-tour="calculadora-pr-odometro"
                className="space-y-2.5 border-t border-zinc-100 pt-4 dark:border-zinc-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Odômetro{" "}
                    <span className="font-normal text-zinc-400">
                      (opcional)
                    </span>
                  </Label>
                  {odometer.informado ? (
                    <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                      Rodado:{" "}
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {formatNumeroPtBr(odometer.rodado)} km
                      </span>
                      {selectedValor &&
                        (odometer.rodado > selectedValor.franquiaKm
                          ? ` (+${formatNumeroPtBr(
                              odometer.rodado - selectedValor.franquiaKm
                            )} km exc.)`
                          : " (na franquia)")}
                    </span>
                  ) : (
                    selectedValor && (
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Franquia: {formatNumeroPtBr(selectedValor.franquiaKm)} km
                      </span>
                    )
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-km-inicial"
                      className="text-[11px] text-zinc-500 dark:text-zinc-400"
                    >
                      KM Inicial
                    </Label>
                    <div className="relative">
                      <Gauge className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="calc-km-inicial"
                        type="text"
                        inputMode="decimal"
                        value={kmInicialInput}
                        onChange={(e) => setKmInicialInput(e.target.value)}
                        placeholder="Ex.: 124500"
                        className={cn(
                          "pl-9 pr-10 tabular-nums",
                          odometer.invalidInicial &&
                            "border-red-500 focus-visible:ring-red-500"
                        )}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
                        km
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="calc-km-final"
                      className="text-[11px] text-zinc-500 dark:text-zinc-400"
                    >
                      KM Final
                    </Label>
                    <div className="relative">
                      <Route className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="calc-km-final"
                        type="text"
                        inputMode="decimal"
                        value={kmFinalInput}
                        onChange={(e) => setKmFinalInput(e.target.value)}
                        placeholder="Ex.: 124575"
                        className={cn(
                          "pl-9 pr-10 tabular-nums",
                          odometer.invalidFinal &&
                            "border-red-500 focus-visible:ring-red-500"
                        )}
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400">
                        km
                      </span>
                    </div>
                  </div>
                </div>

                {odometer.message && (
                  <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                    {odometer.message}
                  </p>
                )}
              </div>

              {/* 4. Regra de Hora Excedente */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-900">
                <div>
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                    Hora excedente
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {modoHoraExcedente === MODO_HORA_EXCEDENTE.PROPORCIONAL
                      ? "Cálculo exato por minuto excedente"
                      : "Arredonda frações para cima (hora cheia)"}
                  </span>
                </div>

                <div className="inline-grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-900/50 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setModoHoraExcedente(MODO_HORA_EXCEDENTE.PROPORCIONAL)
                    }
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      modoHoraExcedente === MODO_HORA_EXCEDENTE.PROPORCIONAL
                        ? "bg-zinc-900 text-zinc-50 shadow-xs dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    Proporcional
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setModoHoraExcedente(MODO_HORA_EXCEDENTE.HORA_CHEIA)
                    }
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      modoHoraExcedente === MODO_HORA_EXCEDENTE.HORA_CHEIA
                        ? "bg-zinc-900 text-zinc-50 shadow-xs dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    Hora cheia (&uarr;)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end border-t border-zinc-100 pt-4 dark:border-zinc-900">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleReset}
                  disabled={!hasAnyInput}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Limpar
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Resultado */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.08 }}
          className="lg:col-span-5 lg:sticky lg:top-6"
        >
          <Card
            data-tour="calculadora-pr-resultado"
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm"
          >
            <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Resultado
                </CardTitle>
                {calculo.status === "ok" && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Calculado
                  </span>
                )}
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {calculo.status !== "ok" ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 py-12 px-4 text-center dark:border-zinc-800 dark:bg-zinc-900/20 space-y-2">
                  {calculo.status === "invalid_range" ||
                  calculo.status === "invalid_odometer" ? (
                    <AlertTriangle className="h-6 w-6 text-red-500" />
                  ) : (
                    <Calculator className="h-6 w-6 text-zinc-400" />
                  )}
                  <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 max-w-xs">
                    {calculo.message}
                  </p>
                </div>
              ) : (
                <>
                  {/* Total */}
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Valor Total
                      </span>
                      <span className="font-medium text-zinc-600 dark:text-zinc-400 truncate max-w-[170px]">
                        {calculo.tipo}
                      </span>
                    </div>

                    <p className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 tabular-nums">
                      {formatReaisBrl(calculo.valores.valorTotal)}
                    </p>
                  </div>

                  {/* Detalhamento */}
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-900 text-xs">
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div>
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          Valor Fixo
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Franquia: {formatNumeroPtBr(calculo.tempo.franquiaHoras)}
                          h / {formatNumeroPtBr(calculo.km.franquiaKm)} km
                        </p>
                      </div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatReaisBrl(calculo.valores.valorFixo)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div>
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          Horas Excedentes
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {calculo.tempo.excedeuFranquia
                            ? `${calculo.tempo.excedenteLabel} (${formatNumeroPtBr(
                                calculo.tempo.horasExcedentesCobradas
                              )}h × ${formatReaisBrl(
                                calculo.valores.valorHoraAdicional
                              )}/h)`
                            : `Dentro da franquia (${calculo.tempo.totalLabel})`}
                        </p>
                      </div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatReaisBrl(calculo.valores.valorHorasExcedentes)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div>
                        <p className="font-medium text-zinc-800 dark:text-zinc-200">
                          KM Excedente
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {!calculo.km.informado
                            ? "Odômetro não informado"
                            : calculo.km.excedeuFranquia
                            ? `${formatNumeroPtBr(calculo.km.excedente)} km exc. (${formatNumeroPtBr(
                                calculo.km.rodado
                              )} km rodados × ${formatReaisBrl(
                                calculo.valores.valorKmAdicional
                              )}/km)`
                            : `${formatNumeroPtBr(
                                calculo.km.rodado
                              )} km rodados (na franquia)`}
                        </p>
                      </div>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {formatReaisBrl(calculo.valores.valorKmExcedentes)}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleCopyResumo}
                    className="w-full"
                  >
                    <Copy className="h-4 w-4" />
                    Copiar Resumo
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
