"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { formatarLotacao } from "@/lib/frases-lousa";

const API = "/api/home/frases-lousa";

// Montado só com o painel aberto: a fila é lida do banco apenas quando alguém vai aprovar
function Fila({ onMudou }) {
  const { apiFetch } = useApiAuth();
  const [fila, setFila] = useState(null);
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState(null);
  const [recusando, setRecusando] = useState(null);

  const carregar = useCallback(() => {
    apiFetch(`${API}?fila=1`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Não foi possível carregar a fila.");
        setErro("");
        setFila(data.frases);
      })
      .catch((error) => setErro(error.message));
  }, [apiFetch]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function moderar(id, aprovar) {
    setProcessando(id);
    try {
      const res = await apiFetch(
        aprovar ? API : `${API}?id=${encodeURIComponent(id)}`,
        aprovar
          ? {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id }),
            }
          : { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível atualizar a frase.");

      toast.success(aprovar ? "Frase aprovada e escrita na lousa." : "Frase recusada.");
      setFila((atual) => atual.filter((item) => item.id !== id));
      onMudou();
    } catch (error) {
      toast.error(error.message);
      carregar();
    } finally {
      setProcessando(null);
      setRecusando(null);
    }
  }

  if (erro) {
    return (
      <div className="py-10 text-center text-sm">
        <p className="text-red-600 dark:text-red-400">{erro}</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={carregar}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (!fila) {
    return <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-zinc-500" />;
  }

  if (fila.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
        Nenhuma frase aguardando aprovação.
      </p>
    );
  }

  return (
    <ul className="mt-2">
      <AnimatePresence initial={false}>
        {fila.map((item) => (
          <motion.li
            key={item.id}
            layout
            exit={{ opacity: 0, x: 24 }}
            className="border-b border-zinc-200 py-4 last:border-0 dark:border-zinc-800"
          >
            <p className="text-base break-words">{item.frase}</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {[item.autor, formatarLotacao(item)].filter(Boolean).join(" · ")}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                disabled={Boolean(processando)}
                onClick={() => moderar(item.id, true)}
              >
                {processando === item.id && recusando !== item.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Aprovar
              </Button>

              {recusando === item.id ? (
                <>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={Boolean(processando)}
                    onClick={() => moderar(item.id, false)}
                  >
                    Confirmar recusa
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setRecusando(null)}>
                    Voltar
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(processando)}
                  onClick={() => setRecusando(item.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Recusar
                </Button>
              )}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function LousaAprovacaoSheet({ open, onOpenChange, onMudou }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onClose={() => onOpenChange(false)} className="justify-start lg:w-[32rem]">
        <SheetHeader>
          <SheetTitle>Frases aguardando aprovação</SheetTitle>
          <SheetDescription>Da mais antiga para a mais nova.</SheetDescription>
        </SheetHeader>
        <Fila onMudou={onMudou} />
      </SheetContent>
    </Sheet>
  );
}
