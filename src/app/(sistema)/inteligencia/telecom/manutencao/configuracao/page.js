"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  SlidersHorizontal,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Loader2,
  CheckCircle2,
  ListChecks,
  Camera,
  HelpCircle,
  BatteryCharging,
  AlignLeft,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/manutencao/relatorios/configuracao";

const CAMPO_TIPOS = [
  {
    value: "checklist_buttons",
    label: "Checklist (Botões Múltipla Escolha)",
    icon: ListChecks,
  },
  {
    value: "photo_only",
    label: "Foto Direta",
    icon: Camera,
  },
  {
    value: "conditional_photo",
    label: "Pergunta Sim/Não + Foto",
    icon: HelpCircle,
  },
  {
    value: "battery_interconnection",
    label: "Interligação de Baterias (Foto + Vídeo)",
    icon: BatteryCharging,
  },
  {
    value: "textarea",
    label: "Texto Livre (Observações)",
    icon: AlignLeft,
  },
];

function ToggleSwitch({ checked, onCheckedChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      onClick={() => onCheckedChange(!checked)}
      className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer text-zinc-700 dark:text-zinc-300"
    >
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
          checked
            ? "border-blue-600 bg-blue-600"
            : "border-zinc-300 bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800"
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5"
          )}
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

function createEmptyCampo(tipo = "conditional_photo") {
  const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: `campo_${uid}`,
    tipo,
    label: "",
    descricao: "",
    obrigatorio: true,
    ...(tipo === "checklist_buttons" ? { opcoes: ["Novo Item"] } : {}),
    ...(tipo === "conditional_photo" ? { fotoObrigatoriaMesmoSeNao: false } : {}),
    ...(tipo === "battery_interconnection"
      ? { fotoObrigatoriaMesmoSeNao: false, videoObrigatorioSeSim: true }
      : {}),
  };
}

function moveItem(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

export default function ConfiguracaoRelatoriosPage() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [fases, setFases] = useState([]);
  const [activeFaseIdx, setActiveFaseIdx] = useState(0);
  const [isDefault, setIsDefault] = useState(true);
  const [metaInfo, setMetaInfo] = useState({
    atualizadoEm: null,
    atualizadoPor: null,
  });
  const [newOptionDrafts, setNewOptionDrafts] = useState({});

  const carregarConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "GET",
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao carregar configuração", {
          description: data.error || "Tente novamente.",
        });
        return;
      }
      setFases(Array.isArray(data.fases) ? data.fases : []);
      setIsDefault(Boolean(data.isDefault));
      setMetaInfo({
        atualizadoEm: data.atualizadoEm || null,
        atualizadoPor: data.atualizadoPor || null,
      });
      setActiveFaseIdx(0);
    } catch {
      toast.error("Falha de conexão ao carregar configuração.");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const res = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!isMounted) return;
        if (res.ok) {
          setFases(Array.isArray(data.fases) ? data.fases : []);
          setIsDefault(Boolean(data.isDefault));
          setMetaInfo({
            atualizadoEm: data.atualizadoEm || null,
            atualizadoPor: data.atualizadoPor || null,
          });
        } else {
          toast.error("Erro ao carregar configuração", {
            description: data.error,
          });
        }
      } catch {
        if (isMounted) toast.error("Falha de conexão.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const updateFase = (idx, updater) => {
    setFases((prev) =>
      prev.map((f, i) => (i === idx ? { ...f, ...updater(f) } : f))
    );
  };

  const handleAddFase = () => {
    const num = fases.length + 1;
    const nova = {
      id: `fase_${num}_${Date.now().toString(36)}`,
      ordem: num,
      titulo: `Fase ${num} — Nova Etapa`,
      subtitulo: "",
      campos: [createEmptyCampo("photo_only")],
    };
    setFases((prev) => [...prev, nova]);
    setActiveFaseIdx(fases.length);
  };

  const handleRemoveFase = (idx) => {
    if (fases.length <= 1) {
      toast.error("O relatório precisa ter pelo menos uma fase.");
      return;
    }
    setFases((prev) => prev.filter((_, i) => i !== idx));
    setActiveFaseIdx((curr) => Math.max(0, Math.min(curr, fases.length - 2)));
  };

  const handleMoveFase = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= fases.length) return;
    setFases((prev) => moveItem(prev, idx, delta));
    setActiveFaseIdx(target);
  };

  const updateCampo = (faseIdx, campoIdx, patch) => {
    updateFase(faseIdx, (fase) => ({
      campos: (fase.campos || []).map((c, j) => {
        if (j !== campoIdx) return c;
        const next = { ...c, ...patch };
        if (patch.tipo && patch.tipo !== c.tipo) {
          if (patch.tipo === "checklist_buttons" && !Array.isArray(next.opcoes)) {
            next.opcoes = ["Item 1"];
          }
          if (
            patch.tipo === "conditional_photo" &&
            typeof next.fotoObrigatoriaMesmoSeNao !== "boolean"
          ) {
            next.fotoObrigatoriaMesmoSeNao = false;
          }
          if (patch.tipo === "battery_interconnection") {
            next.videoObrigatorioSeSim =
              typeof next.videoObrigatorioSeSim === "boolean"
                ? next.videoObrigatorioSeSim
                : true;
          }
        }
        return next;
      }),
    }));
  };

  const handleAddCampo = (faseIdx) => {
    updateFase(faseIdx, (fase) => ({
      campos: [...(fase.campos || []), createEmptyCampo("conditional_photo")],
    }));
  };

  const handleRemoveCampo = (faseIdx, campoIdx) => {
    const fase = fases[faseIdx];
    if (!fase || (fase.campos || []).length <= 1) {
      toast.error("Cada fase deve ter ao menos um campo.");
      return;
    }
    updateFase(faseIdx, (f) => ({
      campos: (f.campos || []).filter((_, j) => j !== campoIdx),
    }));
  };

  const handleMoveCampo = (faseIdx, campoIdx, delta) => {
    updateFase(faseIdx, (f) => ({
      campos: moveItem(f.campos || [], campoIdx, delta),
    }));
  };

  const handleAddChecklistOption = (faseIdx, campoIdx, campoKey) => {
    const raw = (newOptionDrafts[campoKey] || "").trim();
    if (!raw) return;
    const campo = fases[faseIdx]?.campos?.[campoIdx];
    const current = Array.isArray(campo?.opcoes) ? campo.opcoes : [];
    if (current.includes(raw)) {
      toast.info("Esta opção já existe no checklist.");
      return;
    }
    updateCampo(faseIdx, campoIdx, { opcoes: [...current, raw] });
    setNewOptionDrafts((prev) => ({ ...prev, [campoKey]: "" }));
  };

  const handleRemoveChecklistOption = (faseIdx, campoIdx, optIdx) => {
    const campo = fases[faseIdx]?.campos?.[campoIdx];
    const current = Array.isArray(campo?.opcoes) ? campo.opcoes : [];
    if (current.length <= 1) {
      toast.error("O checklist precisa ter ao menos uma opção.");
      return;
    }
    updateCampo(faseIdx, campoIdx, {
      opcoes: current.filter((_, i) => i !== optIdx),
    });
  };

  const handleSalvar = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(API_ENDPOINT, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fases }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Não foi possível salvar", {
          description: data.error || "Revise os campos preenchidos.",
        });
        return;
      }
      setFases(data.fases || fases);
      setIsDefault(false);
      setMetaInfo({
        atualizadoEm: data.atualizadoEm || null,
        atualizadoPor: data.atualizadoPor || null,
      });
      toast.success("Configuração salva!", {
        description:
          "Os novos relatórios de campo já usarão esta estrutura.",
      });
    } catch {
      toast.error("Falha de conexão ao salvar configuração.");
    } finally {
      setSaving(false);
    }
  };

  const handleRestaurarPadrao = async () => {
    setResetting(true);
    try {
      const res = await apiFetch(API_ENDPOINT, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao restaurar padrão", {
          description: data.error || "Tente novamente.",
        });
        return;
      }
      setFases(data.fases || []);
      setIsDefault(true);
      setMetaInfo({ atualizadoEm: null, atualizadoPor: null });
      setActiveFaseIdx(0);
      toast.success("Configuração restaurada para o padrão do sistema.");
    } catch {
      toast.error("Falha de conexão ao restaurar padrão.");
    } finally {
      setResetting(false);
    }
  };

  const faseAtual = fases[activeFaseIdx] || null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      <motion.div
        data-tour="telecom-manutencao-config-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Manutenção</span>
            <span>&bull;</span>
            <span>Relatórios</span>
            <span>&bull;</span>
            <span>Configuração</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
                <SlidersHorizontal className="h-5 w-5" />
              </span>
              Configuração dos Relatórios
            </h1>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                isDefault
                  ? "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  : "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400"
              )}
            >
              <CheckCircle2 className="h-3 w-3" />
              {isDefault ? "Schema Padrão" : "Personalizado"}
            </span>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Defina as fases, perguntas, itens de checklist e obrigatoriedade de
            fotos/vídeos preenchidos pelos técnicos em campo.
            {metaInfo.atualizadoEm && (
              <span className="ml-1.5">
                Última atualização:{" "}
                {new Date(metaInfo.atualizadoEm).toLocaleString("pt-BR")}
                {metaInfo.atualizadoPor ? ` por ${metaInfo.atualizadoPor}` : ""}.
              </span>
            )}
          </p>
        </div>

        <div
          data-tour="telecom-manutencao-config-actions"
          className="flex flex-wrap items-center gap-2.5 shrink-0"
        >
          <Link href="/inteligencia/telecom/manutencao/relatorios">
            <Button type="button" variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={carregarConfig}
            disabled={loading || saving || resetting}
          >
            Recarregar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleRestaurarPadrao}
            disabled={loading || saving || resetting || isDefault}
            className="text-amber-600 border-amber-500/30 hover:bg-amber-500/10 dark:text-amber-400"
          >
            {resetting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            Restaurar Padrão
          </Button>
          <Button
            type="button"
            onClick={handleSalvar}
            disabled={loading || saving || resetting}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Salvar Configuração
          </Button>
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-zinc-500">
          <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
          <span className="text-xs">Carregando estrutura do formulário...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Coluna Esquerda: Lista de Fases */}
          <Card
            data-tour="telecom-manutencao-config-fases"
            className="lg:col-span-4 border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950 h-fit"
          >
            <CardHeader className="pb-3 flex flex-row items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Fases do Preenchimento</h2>
                <p className="text-[11px] text-zinc-500">
                  Selecione uma fase para editar seus campos.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddFase}
                className="h-8 text-xs border-blue-500/30 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Fase
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {fases.map((fase, idx) => {
                const active = idx === activeFaseIdx;
                return (
                  <div
                    key={fase.id || idx}
                    className={cn(
                      "rounded-xl border p-3 transition-colors",
                      active
                        ? "border-blue-500 bg-blue-500/10"
                        : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:bg-zinc-900"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFaseIdx(idx)}
                        className="flex-1 text-left cursor-pointer min-w-0"
                      >
                        <p
                          className={cn(
                            "text-xs font-bold truncate",
                            active
                              ? "text-blue-700 dark:text-blue-300"
                              : "text-zinc-900 dark:text-zinc-100"
                          )}
                        >
                          {fase.titulo || `Fase ${idx + 1}`}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {(fase.campos || []).length}{" "}
                          {(fase.campos || []).length === 1 ? "campo" : "campos"}
                        </p>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={idx === 0}
                          onClick={() => handleMoveFase(idx, -1)}
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={idx === fases.length - 1}
                          onClick={() => handleMoveFase(idx, 1)}
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={fases.length <= 1}
                          onClick={() => handleRemoveFase(idx)}
                          className="text-red-500 hover:text-red-600"
                          title="Remover fase"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Coluna Direita: Detalhes da Fase e Campos */}
          {faseAtual && (
            <div
              data-tour="telecom-manutencao-config-editor"
              className="lg:col-span-8 space-y-4"
            >
              <Card className="border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950">
                <CardHeader className="pb-3">
                  <h2 className="text-sm font-bold">
                    Dados da Fase {activeFaseIdx + 1}
                  </h2>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fase-titulo" className="text-xs">
                      Título da Fase *
                    </Label>
                    <Input
                      id="fase-titulo"
                      value={faseAtual.titulo || ""}
                      onChange={(e) =>
                        updateFase(activeFaseIdx, () => ({
                          titulo: e.target.value,
                        }))
                      }
                      placeholder="Ex: Fase 1 — Checklist"
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="fase-subtitulo" className="text-xs">
                      Subtítulo / Orientação
                    </Label>
                    <Input
                      id="fase-subtitulo"
                      value={faseAtual.subtitulo || ""}
                      onChange={(e) =>
                        updateFase(activeFaseIdx, () => ({
                          subtitulo: e.target.value,
                        }))
                      }
                      placeholder="Instrução exibida ao técnico"
                      className="text-xs"
                    />
                  </div>
                </CardContent>
              </Card>

              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  Campos desta Fase ({(faseAtual.campos || []).length})
                </h3>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleAddCampo(activeFaseIdx)}
                  className="bg-blue-600 text-white hover:bg-blue-700 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Adicionar Campo
                </Button>
              </div>

              <div className="space-y-3">
                {(faseAtual.campos || []).map((campo, cIdx) => {
                  const campoKey = `${activeFaseIdx}_${campo.id || cIdx}`;
                  const tipoInfo = CAMPO_TIPOS.find(
                    (t) => t.value === campo.tipo
                  );
                  const TipoIcon = tipoInfo?.icon || HelpCircle;

                  return (
                    <Card
                      key={campoKey}
                      className="border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950"
                    >
                      <CardContent className="p-4 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 pb-3 dark:border-zinc-800/70">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                              <TipoIcon className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-xs font-bold">
                              Campo #{cIdx + 1}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-400">
                              ({campo.id})
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={cIdx === 0}
                              onClick={() =>
                                handleMoveCampo(activeFaseIdx, cIdx, -1)
                              }
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={
                                cIdx === (faseAtual.campos || []).length - 1
                              }
                              onClick={() =>
                                handleMoveCampo(activeFaseIdx, cIdx, 1)
                              }
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              disabled={(faseAtual.campos || []).length <= 1}
                              onClick={() =>
                                handleRemoveCampo(activeFaseIdx, cIdx)
                              }
                              className="text-red-500 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label className="text-xs">Rótulo / Pergunta *</Label>
                            <Input
                              value={campo.label || ""}
                              onChange={(e) =>
                                updateCampo(activeFaseIdx, cIdx, {
                                  label: e.target.value,
                                })
                              }
                              placeholder="Ex: Possui Câmera Externa?"
                              className="text-xs"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs">Tipo de Campo</Label>
                            <SearchableSelect
                              value={campo.tipo}
                              onValueChange={(val) =>
                                updateCampo(activeFaseIdx, cIdx, { tipo: val })
                              }
                              options={CAMPO_TIPOS.map((t) => ({
                                value: t.value,
                                label: t.label,
                              }))}
                              placeholder="Selecione o tipo..."
                              searchPlaceholder="Buscar tipo..."
                              className="h-9 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Descrição / Instrução ao Técnico
                          </Label>
                          <Input
                            value={campo.descricao || ""}
                            onChange={(e) =>
                              updateCampo(activeFaseIdx, cIdx, {
                                descricao: e.target.value,
                              })
                            }
                            placeholder="Texto auxiliar exibido abaixo da pergunta"
                            className="text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-6 pt-1">
                          <ToggleSwitch
                            checked={Boolean(campo.obrigatorio)}
                            onCheckedChange={(checked) =>
                              updateCampo(activeFaseIdx, cIdx, {
                                obrigatorio: checked,
                              })
                            }
                            label="Preenchimento Obrigatório"
                          />

                          {campo.tipo === "conditional_photo" && (
                            <ToggleSwitch
                              checked={Boolean(campo.fotoObrigatoriaMesmoSeNao)}
                              onCheckedChange={(checked) =>
                                updateCampo(activeFaseIdx, cIdx, {
                                  fotoObrigatoriaMesmoSeNao: checked,
                                })
                              }
                              label='Exigir foto mesmo se responder "Não"'
                            />
                          )}

                          {campo.tipo === "battery_interconnection" && (
                            <ToggleSwitch
                              checked={Boolean(campo.videoObrigatorioSeSim)}
                              onCheckedChange={(checked) =>
                                updateCampo(activeFaseIdx, cIdx, {
                                  videoObrigatorioSeSim: checked,
                                })
                              }
                              label='Exigir vídeo se responder "Sim"'
                            />
                          )}
                        </div>

                        {campo.tipo === "checklist_buttons" && (
                          <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800/80 dark:bg-zinc-900/50">
                            <Label className="text-xs font-semibold">
                              Opções do Checklist ({(campo.opcoes || []).length})
                            </Label>

                            <div className="flex flex-wrap gap-1.5">
                              {(campo.opcoes || []).map((op, opIdx) => (
                                <span
                                  key={`${op}_${opIdx}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300"
                                >
                                  {op}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRemoveChecklistOption(
                                        activeFaseIdx,
                                        cIdx,
                                        opIdx
                                      )
                                    }
                                    className="rounded-full p-0.5 hover:bg-blue-500/20 cursor-pointer"
                                    title="Remover opção"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>

                            <div className="flex gap-2">
                              <Input
                                value={newOptionDrafts[campoKey] || ""}
                                onChange={(e) =>
                                  setNewOptionDrafts((prev) => ({
                                    ...prev,
                                    [campoKey]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddChecklistOption(
                                      activeFaseIdx,
                                      cIdx,
                                      campoKey
                                    );
                                  }
                                }}
                                placeholder="Adicionar nova opção e pressionar Enter..."
                                className="h-8 text-xs"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  handleAddChecklistOption(
                                    activeFaseIdx,
                                    cIdx,
                                    campoKey
                                  )
                                }
                                className="h-8 text-xs shrink-0"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Incluir
                              </Button>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
