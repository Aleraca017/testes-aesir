"use client";

import React, { useMemo, useState } from "react";
import { Building2, Check, Loader2, Network, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function OrganogramaSheet({
  open,
  onOpenChange,
  mode = "create",
  initialData = null,
  diretorias = [],
  submitting = false,
  onSubmit,
}) {
  const [prevOpen, setPrevOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [diretoriaId, setDiretoriaId] = useState("");
  const [importarDiretoria, setImportarDiretoria] = useState(true);

  if (open && !prevOpen) {
    setPrevOpen(true);
    if (mode === "edit" && initialData) {
      setNome(initialData.nome || "");
      setDescricao(initialData.descricao || "");
      setDiretoriaId(initialData.diretoriaId || "");
      setImportarDiretoria(false);
    } else {
      setNome("");
      setDescricao("");
      setDiretoriaId("");
      setImportarDiretoria(true);
    }
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const diretoriaOptions = useMemo(
    () =>
      diretorias.map((d) => ({
        value: d.id,
        label: d.nome,
        icon: Building2,
      })),
    [diretorias]
  );

  const selectedDiretoria = useMemo(
    () => diretorias.find((d) => d.id === diretoriaId) || null,
    [diretorias, diretoriaId]
  );

  const handleDiretoriaChange = (val) => {
    const nextId = val || "";
    setDiretoriaId(nextId);
    if (mode === "create" && !nome.trim() && nextId) {
      const found = diretorias.find((d) => d.id === nextId);
      if (found?.nome) {
        setNome(found.nome);
      }
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!nome.trim() || submitting) return;
    onSubmit?.({
      nome: nome.trim(),
      descricao: descricao.trim(),
      diretoriaId: diretoriaId || null,
      importarDiretoria: mode === "create" && Boolean(diretoriaId) && importarDiretoria,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onClose={() => onOpenChange?.(false)}>
        <div className="space-y-6">
          <SheetHeader>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              <Network className="h-3.5 w-3.5" />
              {mode === "create" ? "Novo Organograma" : "Editar Informações"}
            </div>
            <SheetTitle>
              {mode === "create"
                ? "Criar Organograma de Time"
                : `Editar: ${initialData?.nome || "Organograma"}`}
            </SheetTitle>
            <SheetDescription>
              {mode === "create"
                ? "Defina o nome do organograma. Os níveis padrão de cargo já serão iniciados em ordem hierárquica e poderão ser editados depois."
                : "Atualize o nome, descrição ou diretoria de referência deste organograma."}
            </SheetDescription>
          </SheetHeader>

          <form
            id="organograma-meta-form"
            onSubmit={handleFormSubmit}
            className="space-y-5 pt-2"
          >
            <div className="space-y-2">
              <Label htmlFor="organograma-nome">Nome do Organograma</Label>
              <Input
                id="organograma-nome"
                type="text"
                required
                maxLength={120}
                placeholder="Ex.: Diretoria de Operações, Time de Inteligência, DOP..."
                value={nome}
                onChange={(e) => setNome(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="organograma-diretoria">
                Diretoria de Referência (opcional)
              </Label>
              <SearchableSelect
                id="organograma-diretoria"
                value={diretoriaId}
                onValueChange={handleDiretoriaChange}
                options={diretoriaOptions}
                placeholder="Selecione uma diretoria de referência..."
                searchPlaceholder="Buscar diretoria..."
                emptyMessage="Nenhuma diretoria encontrada."
                clearOptionLabel="Sem diretoria vinculada"
                clearOptionValue=""
                allowClear
                icon={Building2}
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Usada apenas como referência visual e filtro rápido. Colaboradores internos de qualquer diretoria podem participar deste organograma.
              </p>
            </div>

            {mode === "create" && selectedDiretoria && (
              <button
                type="button"
                onClick={() => setImportarDiretoria((prev) => !prev)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                  importarDiretoria
                    ? "border-zinc-900 bg-zinc-900/5 text-zinc-950 dark:border-zinc-100 dark:bg-zinc-100/10 dark:text-zinc-50"
                    : "border-zinc-200 bg-zinc-50/70 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:bg-zinc-900"
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                    importarDiretoria
                      ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                      : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                  )}
                >
                  {importarDiretoria && <Check className="h-3 w-3 stroke-[2.5]" />}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span>
                      Importar colaboradores internos de {selectedDiretoria.nome}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Adiciona automaticamente os usuários internos vinculados a esta diretoria e pré-classifica seus cards conforme o cargo cadastrado.
                  </p>
                </div>
              </button>
            )}

            <div className="space-y-2">
              <Label htmlFor="organograma-descricao">
                Descrição (opcional)
              </Label>
              <Input
                id="organograma-descricao"
                type="text"
                maxLength={300}
                placeholder="Breve resumo da estrutura ou objetivo deste time..."
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
              />
            </div>
          </form>
        </div>

        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange?.(false)}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="organograma-meta-form"
            disabled={submitting || !nome.trim()}
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Salvando...
              </>
            ) : mode === "create" ? (
              "Criar Organograma"
            ) : (
              "Salvar Informações"
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
