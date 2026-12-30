"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { createDefaultNiveis, slugifyNivelId } from "@/lib/meu-time";

export function NiveisSheet({
  open,
  onOpenChange,
  niveis = [],
  membros = [],
  onApply,
}) {
  const [prevOpen, setPrevOpen] = useState(false);
  const [draftNiveis, setDraftNiveis] = useState([]);
  const [novoNivelNome, setNovoNivelNome] = useState("");

  if (open && !prevOpen) {
    setPrevOpen(true);
    setDraftNiveis(
      (niveis.length > 0 ? niveis : createDefaultNiveis())
        .slice()
        .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
        .map((n, idx) => ({ id: n.id, nome: n.nome, ordem: idx }))
    );
    setNovoNivelNome("");
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const contagemPorNivel = useMemo(() => {
    const map = new Map();
    for (const m of membros) {
      if (!m?.nivelId) continue;
      map.set(m.nivelId, (map.get(m.nivelId) || 0) + 1);
    }
    return map;
  }, [membros]);

  const handleRename = (id, nextNome) => {
    setDraftNiveis((prev) =>
      prev.map((n) => (n.id === id ? { ...n, nome: nextNome } : n))
    );
  };

  const handleMove = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draftNiveis.length) return;
    setDraftNiveis((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return next.map((n, idx) => ({ ...n, ordem: idx }));
    });
  };

  const handleRemove = (id) => {
    if (draftNiveis.length <= 1) {
      toast.warning("Mínimo de um nível", {
        description: "O organograma precisa ter pelo menos um nível de cargo.",
      });
      return;
    }
    setDraftNiveis((prev) =>
      prev
        .filter((n) => n.id !== id)
        .map((n, idx) => ({ ...n, ordem: idx }))
    );
  };

  const handleAddNivel = (insertAtTop = false) => {
    const trimmed = novoNivelNome.trim();
    if (!trimmed) return;

    const jaExiste = draftNiveis.some(
      (n) => n.nome.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (jaExiste) {
      toast.info("Nível já existente", {
        description: `Já existe um nível chamado "${trimmed}".`,
      });
      return;
    }

    const existingIds = new Set(draftNiveis.map((n) => n.id));
    const newId = slugifyNivelId(trimmed, existingIds);

    setDraftNiveis((prev) => {
      const novoItem = { id: newId, nome: trimmed, ordem: 0 };
      const next = insertAtTop ? [novoItem, ...prev] : [...prev, novoItem];
      return next.map((n, idx) => ({ ...n, ordem: idx }));
    });
    setNovoNivelNome("");
  };

  const handleRestoreDefaults = () => {
    setDraftNiveis(createDefaultNiveis());
    toast.info("Níveis padrão restaurados", {
      description: "Clique em Aplicar Níveis para atualizar a estrutura.",
    });
  };

  const handleApply = (e) => {
    e.preventDefault();
    const validos = draftNiveis
      .map((n) => ({ ...n, nome: n.nome.trim() }))
      .filter((n) => n.nome.length > 0)
      .map((n, idx) => ({ id: n.id, nome: n.nome, ordem: idx }));

    if (validos.length === 0) {
      toast.error("Informe ao menos um nível", {
        description: "Todo nível precisa ter um nome válido.",
      });
      return;
    }

    onApply?.(validos);
    onOpenChange?.(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onClose={() => onOpenChange?.(false)}>
        <div className="space-y-6">
          <SheetHeader>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              <Layers className="h-3.5 w-3.5" />
              Hierarquia de Cargos
            </div>
            <SheetTitle>Gerenciar Níveis do Organograma</SheetTitle>
            <SheetDescription>
              Ordene do topo para a base hierárquica (ex.: CEO, Diretor, Coordenador, Supervisor, Analista, Assistente, Jovem Aprendiz).
            </SheetDescription>
          </SheetHeader>

          <form
            id="niveis-organograma-form"
            onSubmit={handleApply}
            className="space-y-5 pt-2"
          >
            {/* Adicionar Novo Nível */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="novo-nivel-nome" className="text-xs font-semibold">
                  Adicionar novo nível hierárquico
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleRestoreDefaults}
                  className="h-7 px-2 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Restaurar padrão
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="novo-nivel-nome"
                  type="text"
                  maxLength={60}
                  placeholder="Ex.: Diretor Executivo, Líder Técnico, Estagiário..."
                  value={novoNivelNome}
                  onChange={(e) => setNovoNivelNome(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddNivel(false);
                    }
                  }}
                  className="bg-white dark:bg-zinc-950"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!novoNivelNome.trim()}
                    onClick={() => handleAddNivel(false)}
                    className="h-10 px-3 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </Button>
                </div>
              </div>
            </div>

            {/* Lista Ordenável de Níveis */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 px-1">
                <span>Ordem hierárquica ({draftNiveis.length} níveis)</span>
                <span>Topo &rarr; Base</span>
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {draftNiveis.map((nivel, idx) => {
                  const qtdMembros = contagemPorNivel.get(nivel.id) || 0;
                  return (
                    <div
                      key={nivel.id}
                      className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-[11px] font-bold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                        {idx + 1}º
                      </span>

                      <Input
                        type="text"
                        value={nivel.nome}
                        maxLength={60}
                        onChange={(e) => handleRename(nivel.id, e.target.value)}
                        aria-label={`Nome do nível ${idx + 1}`}
                        className="h-8 text-xs font-medium flex-1"
                      />

                      <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                        {qtdMembros} card{qtdMembros === 1 ? "" : "s"}
                      </span>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          title="Subir nível na hierarquia"
                          className="h-7 w-7 p-0"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === draftNiveis.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          title="Descer nível na hierarquia"
                          className="h-7 w-7 p-0"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={draftNiveis.length <= 1}
                          onClick={() => handleRemove(nivel.id)}
                          title={
                            qtdMembros > 0
                              ? "Remover nível (os cards serão movidos para Sem nível definido)"
                              : "Remover nível"
                          }
                          className="h-7 w-7 p-0 text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </form>
        </div>

        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange?.(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form="niveis-organograma-form">
            Aplicar Níveis
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
