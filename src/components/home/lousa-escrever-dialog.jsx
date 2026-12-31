"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { FRASE_MAX, FRASE_MIN, normalizarFrase } from "@/lib/frases-lousa";
import { cn } from "@/lib/utils";
import { SUPERFICIE_LOUSA, TRACO_GIZ, fonteGiz } from "./lousa-estilo";

export function LousaEscreverDialog({ open, onOpenChange, onEnviada }) {
  const { apiFetch } = useApiAuth();
  const [frase, setFrase] = useState("");
  const [enviando, setEnviando] = useState(false);
  const valida = normalizarFrase(frase).length >= FRASE_MIN;

  async function enviar(event) {
    event.preventDefault();
    if (!valida || enviando) return;

    setEnviando(true);
    try {
      const res = await apiFetch("/api/home/frases-lousa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frase }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível salvar a frase.");

      toast.success("Frase enviada. Ela vai para a lousa depois de aprovada.");
      setFrase("");
      onOpenChange(false);
      onEnviada();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} closeOnBackdrop={!enviando}>
      <DialogContent onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle>Escrever na lousa</DialogTitle>
          <DialogDescription>
            Sua frase aparece para todos, com seu nome e lotação, depois de aprovada.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={enviar} className="mt-4">
          <label htmlFor="frase-lousa" className="sr-only">
            Frase
          </label>
          <textarea
            id="frase-lousa"
            autoFocus
            rows={4}
            maxLength={FRASE_MAX}
            value={frase}
            onChange={(event) => setFrase(event.target.value)}
            placeholder="Escreva sua frase aqui..."
            // Só a sombra: a máscara de grão furaria também o fundo do campo
            style={{ textShadow: TRACO_GIZ.textShadow }}
            className={cn(
              fonteGiz.className,
              SUPERFICIE_LOUSA,
              "w-full resize-none rounded-lg border-4 border-[#6a452a] p-4 text-2xl leading-snug text-[#f6f5ee] placeholder:text-white/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            )}
          />
          <p className="mt-1 text-right text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
            {frase.length}/{FRASE_MAX}
          </p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valida || enviando}>
              {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
              Enviar para aprovação
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
