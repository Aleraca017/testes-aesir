"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Columns3,
  FileSpreadsheet,
  Flame,
  MapPin,
  Route,
  Sparkles,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  buildPointsFromMappedSheet,
  detectBestHeaderRowIndex,
  detectTrackerColumnSuggestions,
  extractSheetTable,
} from "@/lib/monta-mapas-spreadsheet";
import { COLOR_PRESETS, PIN_SHAPES } from "@/lib/monta-mapas-utils";
import { cn } from "@/lib/utils";

function buildInitialMapperState(workbook, existingConfig = null) {
  const sheets = workbook?.sheets || [];
  const sheetIndex = existingConfig?.sheetIndex ?? 0;
  const activeSheet = sheets[sheetIndex] || sheets[0] || { name: "Dados", rows: [] };
  const headerRowIndex =
    existingConfig?.headerRowIndex ??
    detectBestHeaderRowIndex(activeSheet.rows);
  const { headers, dataRows } = extractSheetTable(
    activeSheet.rows,
    headerRowIndex
  );
  const suggestions = detectTrackerColumnSuggestions(headers, dataRows);

  return {
    sheetIndex,
    headerRowIndex,
    layerName:
      existingConfig?.layerName ||
      workbook?.fileName?.replace(/\.[^.]+$/, "") ||
      activeSheet.name ||
      "Planilha Importada",
    color: existingConfig?.color || "#2563eb",
    shape: existingConfig?.shape || "pin",
    showPins: existingConfig?.showPins ?? true,
    includeInHeatmap: existingConfig?.includeInHeatmap ?? true,
    connectTrajectory: existingConfig?.connectTrajectory ?? false,
    ignoreZeroCoords: existingConfig?.ignoreZeroCoords ?? true,
    coordMode: existingConfig?.coordMode || suggestions.coordMode,
    latCol: existingConfig?.latCol ?? suggestions.latCol,
    lngCol: existingConfig?.lngCol ?? suggestions.lngCol,
    combinedCol: existingConfig?.combinedCol ?? suggestions.combinedCol,
    titleCol: existingConfig?.titleCol ?? suggestions.titleCol,
    descCol: existingConfig?.descCol ?? suggestions.descCol,
    weightCol: existingConfig?.weightCol ?? suggestions.weightCol,
    orderCol: existingConfig?.orderCol ?? suggestions.orderCol,
    extraCols: existingConfig?.extraCols ?? [],
  };
}

function MapperInner({ workbook, initialConfig, onCancel, onConfirm }) {
  const [form, setForm] = useState(() =>
    buildInitialMapperState(workbook, initialConfig)
  );

  const sheets = workbook?.sheets || [];
  const currentSheet = sheets[form.sheetIndex] || sheets[0] || { rows: [] };

  const { headers, dataRows } = useMemo(
    () => extractSheetTable(currentSheet.rows, form.headerRowIndex),
    [currentSheet.rows, form.headerRowIndex]
  );

  const suggestions = useMemo(
    () => detectTrackerColumnSuggestions(headers, dataRows),
    [headers, dataRows]
  );

  const columnOptions = useMemo(
    () =>
      headers.map((h) => {
        const firstSample = dataRows
          .slice(0, 5)
          .map((r) => String(r[h.index] ?? "").trim())
          .find(Boolean);
        return {
          value: String(h.index),
          label: h.label,
          description: firstSample ? `Ex.: ${firstSample.slice(0, 48)}` : "Vazia",
        };
      }),
    [headers, dataRows]
  );

  const previewResult = useMemo(
    () =>
      buildPointsFromMappedSheet({
        headers,
        dataRows,
        mapping: form,
        ignoreZeroCoords: form.ignoreZeroCoords,
        layerId: "preview",
      }),
    [headers, dataRows, form]
  );

  const handleSheetChange = (nextSheetIdxStr) => {
    const nextIdx = Number(nextSheetIdxStr) || 0;
    const sheet = sheets[nextIdx] || sheets[0];
    const bestHeader = detectBestHeaderRowIndex(sheet?.rows || []);
    const table = extractSheetTable(sheet?.rows || [], bestHeader);
    const sug = detectTrackerColumnSuggestions(table.headers, table.dataRows);
    setForm((prev) => ({
      ...prev,
      sheetIndex: nextIdx,
      headerRowIndex: bestHeader,
      coordMode: sug.coordMode,
      latCol: sug.latCol,
      lngCol: sug.lngCol,
      combinedCol: sug.combinedCol,
      titleCol: sug.titleCol,
      descCol: sug.descCol,
      weightCol: sug.weightCol,
      orderCol: sug.orderCol,
      extraCols: [],
    }));
  };

  const handleHeaderRowChange = (nextRowIdx) => {
    const safeRow = Math.max(0, Math.min(Number(nextRowIdx) || 0, Math.max(0, currentSheet.rows.length - 2)));
    const table = extractSheetTable(currentSheet.rows, safeRow);
    const sug = detectTrackerColumnSuggestions(table.headers, table.dataRows);
    setForm((prev) => ({
      ...prev,
      headerRowIndex: safeRow,
      coordMode: sug.coordMode,
      latCol: sug.latCol,
      lngCol: sug.lngCol,
      combinedCol: sug.combinedCol,
      titleCol: sug.titleCol,
      descCol: sug.descCol,
      weightCol: sug.weightCol,
      orderCol: sug.orderCol,
      extraCols: [],
    }));
  };

  const toggleExtraCol = (colIdxStr) => {
    setForm((prev) => {
      const exists = prev.extraCols.includes(colIdxStr);
      return {
        ...prev,
        extraCols: exists
          ? prev.extraCols.filter((c) => c !== colIdxStr)
          : [...prev.extraCols, colIdxStr],
      };
    });
  };

  const hasValidCoordSelection =
    form.coordMode === "combined"
      ? form.combinedCol !== ""
      : form.latCol !== "" && form.lngCol !== "";

  const canConfirm =
    hasValidCoordSelection && previewResult.stats.validCount > 0;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canConfirm) return;
    onConfirm?.({
      config: form,
      headers,
      dataRows,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-5 overflow-y-auto pr-1">
        <SheetHeader>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            <FileSpreadsheet className="h-4 w-4" />
            Mapeamento de Planilha / Rastreador
          </div>
          <SheetTitle className="text-lg">
            {workbook?.fileName || "Configurar Colunas"}
          </SheetTitle>
          <SheetDescription>
            Identificamos as colunas prováveis da planilha. Confirme ou ajuste
            quais colunas representam Latitude, Longitude, Título e Descrição do
            pin antes de plotar no mapa.
          </SheetDescription>
        </SheetHeader>

        {/* Aba e Linha de Cabeçalho */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {sheets.length > 1 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Aba / Planilha</Label>
              <SearchableSelect
                value={String(form.sheetIndex)}
                onValueChange={handleSheetChange}
                options={sheets.map((s, idx) => ({
                  value: String(idx),
                  label: s.name,
                  description: `${s.rows.length} linha(s)`,
                }))}
                className="h-9 text-xs"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">
              Linha dos Cabeçalhos (Colunas)
            </Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={Math.max(1, currentSheet.rows.length - 1)}
                value={form.headerRowIndex + 1}
                onChange={(e) =>
                  handleHeaderRowChange((Number(e.target.value) || 1) - 1)
                }
                className="h-9 w-24 text-xs"
              />
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {headers.length} coluna(s) • {dataRows.length} linha(s) de dados
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Nome da Camada no Mapa</Label>
            <Input
              type="text"
              value={form.layerName}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, layerName: e.target.value }))
              }
              placeholder="Ex.: Rastreador Placa ABC1D23"
              className="h-9 text-xs"
            />
          </div>
        </div>

        {/* Mapeamento Obrigatório / Opcional */}
        <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <Columns3 className="h-4 w-4 text-blue-500" />
              Qual coluna usar para cada campo?
            </div>

            <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, coordMode: "separate" }))
                }
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  form.coordMode === "separate"
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                )}
              >
                Lat e Long separadas
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, coordMode: "combined" }))
                }
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  form.coordMode === "combined"
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                )}
              >
                Coluna única (Lat, Long)
              </button>
            </div>
          </div>

          {form.coordMode === "separate" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Coluna de Latitude *
                  </Label>
                  {suggestions.latCol !== "" &&
                    suggestions.latCol === form.latCol && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="h-2.5 w-2.5" />
                        Sugerida
                      </span>
                    )}
                </div>
                <SearchableSelect
                  value={form.latCol}
                  onValueChange={(val) =>
                    setForm((prev) => ({ ...prev, latCol: val }))
                  }
                  options={columnOptions}
                  placeholder="Selecione a coluna de Latitude..."
                  searchPlaceholder="Buscar coluna..."
                  allowClear
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Coluna de Longitude *
                  </Label>
                  {suggestions.lngCol !== "" &&
                    suggestions.lngCol === form.lngCol && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="h-2.5 w-2.5" />
                        Sugerida
                      </span>
                    )}
                </div>
                <SearchableSelect
                  value={form.lngCol}
                  onValueChange={(val) =>
                    setForm((prev) => ({ ...prev, lngCol: val }))
                  }
                  options={columnOptions}
                  placeholder="Selecione a coluna de Longitude..."
                  searchPlaceholder="Buscar coluna..."
                  allowClear
                  className="h-9 text-xs"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Coluna com Coordenadas (Lat, Long) *
              </Label>
              <SearchableSelect
                value={form.combinedCol}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, combinedCol: val }))
                }
                options={columnOptions}
                placeholder="Ex.: Coordenadas (-23.5505, -46.6333)"
                searchPlaceholder="Buscar coluna..."
                allowClear
                className="h-9 text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">
                  Coluna de Título do Pin
                </Label>
                {suggestions.titleCol !== "" &&
                  suggestions.titleCol === form.titleCol && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                      <Sparkles className="h-2.5 w-2.5" />
                      Sugerida
                    </span>
                  )}
              </div>
              <SearchableSelect
                value={form.titleCol}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, titleCol: val }))
                }
                options={columnOptions}
                placeholder="Numeração automática (Ponto #1...)"
                clearOptionLabel="Usar numeração automática (Ponto #1, #2...)"
                clearOptionValue=""
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">
                  Coluna de Descrição{" "}
                  <span className="font-normal text-zinc-400">(opcional)</span>
                </Label>
                {suggestions.descCol !== "" &&
                  suggestions.descCol === form.descCol && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                      <Sparkles className="h-2.5 w-2.5" />
                      Sugerida
                    </span>
                  )}
              </div>
              <SearchableSelect
                value={form.descCol}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, descCol: val }))
                }
                options={columnOptions}
                placeholder="Sem descrição"
                clearOptionLabel="Nenhuma descrição"
                clearOptionValue=""
                allowClear
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Coluna de Peso / Calor{" "}
                <span className="font-normal text-zinc-400">(opcional)</span>
              </Label>
              <SearchableSelect
                value={form.weightCol}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, weightCol: val }))
                }
                options={columnOptions}
                placeholder="Peso uniforme (1)"
                clearOptionLabel="Peso uniforme (todos os pontos iguais)"
                clearOptionValue=""
                allowClear
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                Coluna de Data / Ordem{" "}
                <span className="font-normal text-zinc-400">(opcional)</span>
              </Label>
              <SearchableSelect
                value={form.orderCol}
                onValueChange={(val) =>
                  setForm((prev) => ({ ...prev, orderCol: val }))
                }
                options={columnOptions}
                placeholder="Ordem original da planilha"
                clearOptionLabel="Ordem original da planilha"
                clearOptionValue=""
                allowClear
                className="h-9 text-xs"
              />
            </div>
          </div>

          {headers.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <Label className="text-xs font-semibold">
                Colunas extras no balão (popup) do Pin{" "}
                <span className="font-normal text-zinc-400">(opcional)</span>
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {headers.map((h) => {
                  const colStr = String(h.index);
                  const selected = form.extraCols.includes(colStr);
                  return (
                    <button
                      key={colStr}
                      type="button"
                      onClick={() => toggleExtraCol(colStr)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                        selected
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                      )}
                    >
                      {h.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Estilo e Comportamento no Mapa */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Cor da Camada</Label>
              <div className="flex flex-wrap items-center gap-1.5">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, color: c.hex }))
                    }
                    className={cn(
                      "h-6 w-6 rounded-full border-2 transition-transform cursor-pointer",
                      form.color === c.hex
                        ? "border-zinc-950 scale-110 dark:border-white"
                        : "border-transparent hover:scale-105"
                    )}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Formato do Pin</Label>
              <div className="flex flex-wrap gap-1.5">
                {PIN_SHAPES.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, shape: sh.id }))
                    }
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                      form.shape === sh.id
                        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                    )}
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
            <label className="flex items-center gap-2 rounded-lg border border-zinc-200/80 px-3 py-2 text-xs cursor-pointer dark:border-zinc-800">
              <input
                type="checkbox"
                checked={form.showPins}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, showPins: e.target.checked }))
                }
                className="accent-blue-600"
              />
              <MapPin className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              <span>Exibir como Pins</span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-zinc-200/80 px-3 py-2 text-xs cursor-pointer dark:border-zinc-800">
              <input
                type="checkbox"
                checked={form.includeInHeatmap}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    includeInHeatmap: e.target.checked,
                  }))
                }
                className="accent-orange-600"
              />
              <Flame className="h-3.5 w-3.5 text-orange-500 shrink-0" />
              <span>Incluir no Mapa de Calor</span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-zinc-200/80 px-3 py-2 text-xs cursor-pointer dark:border-zinc-800">
              <input
                type="checkbox"
                checked={form.connectTrajectory}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    connectTrajectory: e.target.checked,
                  }))
                }
                className="accent-emerald-600"
              />
              <Route className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Conectar pontos em trajeto</span>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-zinc-200/80 px-3 py-2 text-xs cursor-pointer dark:border-zinc-800">
              <input
                type="checkbox"
                checked={form.ignoreZeroCoords}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    ignoreZeroCoords: e.target.checked,
                  }))
                }
                className="accent-zinc-700"
              />
              <span>Ignorar coordenadas (0, 0)</span>
            </label>
          </div>
        </div>

        {/* Prévia de Dados */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Prévia das primeiras linhas
            </span>
            <span className="text-[11px] text-zinc-500">
              Mostrando até 4 registros
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                <tr>
                  {headers.slice(0, 8).map((h) => {
                    const idxStr = String(h.index);
                    const tags = [];
                    if (form.coordMode === "separate") {
                      if (form.latCol === idxStr) tags.push("LAT");
                      if (form.lngCol === idxStr) tags.push("LONG");
                    } else if (form.combinedCol === idxStr) {
                      tags.push("LAT/LONG");
                    }
                    if (form.titleCol === idxStr) tags.push("TÍTULO");
                    if (form.descCol === idxStr) tags.push("DESC");
                    return (
                      <th
                        key={idxStr}
                        className="whitespace-nowrap px-2.5 py-2 font-semibold border-b border-zinc-200 dark:border-zinc-800"
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{h.label}</span>
                          {tags.map((t) => (
                            <span
                              key={t}
                              className="rounded bg-blue-600 px-1 py-0.2 text-[9px] font-bold text-white"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {dataRows.slice(0, 4).map((row, rIdx) => (
                  <tr
                    key={`prev-row-${rIdx}`}
                    className="bg-white dark:bg-zinc-950"
                  >
                    {headers.slice(0, 8).map((h) => (
                      <td
                        key={`prev-cell-${rIdx}-${h.index}`}
                        className="max-w-[160px] truncate whitespace-nowrap px-2.5 py-1.5 text-zinc-600 dark:text-zinc-400"
                      >
                        {row[h.index] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Status de Validação */}
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-xs",
            canConfirm
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          )}
        >
          {canConfirm ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            {canConfirm ? (
              <>
                <p className="font-semibold">
                  {previewResult.stats.validCount.toLocaleString("pt-BR")}{" "}
                  ponto(s) pronto(s) para o mapa
                </p>
                {(previewResult.stats.invalidCount > 0 ||
                  previewResult.stats.ignoredZero > 0) && (
                  <p className="text-[11px] opacity-85">
                    {previewResult.stats.invalidCount > 0
                      ? `${previewResult.stats.invalidCount} linha(s) sem coordenada válida. `
                      : ""}
                    {previewResult.stats.ignoredZero > 0
                      ? `${previewResult.stats.ignoredZero} registro(s) com (0, 0) ignorados.`
                      : ""}
                  </p>
                )}
              </>
            ) : (
              <p className="font-medium">
                {hasValidCoordSelection
                  ? "Nenhuma coordenada geográfica válida encontrada nas colunas selecionadas. Verifique se Latitude e Longitude estão corretas."
                  : "Selecione as colunas de Latitude e Longitude para montar os pins no mapa."}
              </p>
            )}
          </div>
        </div>
      </div>

      <SheetFooter className="mt-2 pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!canConfirm}>
          Plotar {previewResult.stats.validCount.toLocaleString("pt-BR")} Ponto(s) no Mapa
        </Button>
      </SheetFooter>
    </form>
  );
}

export function SpreadsheetMapperSheet({
  open,
  workbook,
  initialConfig = null,
  onOpenChange,
  onConfirm,
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full sm:max-w-2xl lg:w-[680px]"
        onClose={() => onOpenChange?.(false)}
      >
        {workbook && (
          <MapperInner
            key={`${workbook.fileName}-${initialConfig?.layerId || "new"}`}
            workbook={workbook}
            initialConfig={initialConfig}
            onCancel={() => onOpenChange?.(false)}
            onConfirm={onConfirm}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
