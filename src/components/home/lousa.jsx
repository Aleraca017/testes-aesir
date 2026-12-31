"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ClipboardCheck, Eraser, Loader2, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { formatarLotacao } from "@/lib/frases-lousa";
import { cn } from "@/lib/utils";
import { SUPERFICIE_LOUSA, TRACO_GIZ, fonteGiz, fonteTitulo } from "./lousa-estilo";
import { sortearEscrita } from "./lousa-sorteio";
import { LousaEscreverDialog } from "./lousa-escrever-dialog";
import { LousaAprovacaoSheet } from "./lousa-aprovacao-sheet";

const BOTAO_GIZ =
  "border border-dashed border-white/50 text-white hover:bg-white/10 hover:text-white dark:hover:bg-white/10 dark:hover:text-white focus-visible:ring-white";

// Botão "Retirar" com confirmação; com mouse, só aparece ao passar sobre a frase
function Retirar({ onRetirar }) {
  const [confirmando, setConfirmando] = useState(false);
  const [retirando, setRetirando] = useState(false);

  async function confirmar() {
    setRetirando(true);
    await onRetirar();
    setRetirando(false);
    setConfirmando(false);
  }

  return (
    <div className="mt-2 flex flex-wrap justify-end gap-2">
      {confirmando ? (
        <>
          <Button
            variant="ghost"
            size="sm"
            className={BOTAO_GIZ}
            disabled={retirando}
            onClick={confirmar}
          >
            {retirando && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirmar retirada
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={BOTAO_GIZ}
            disabled={retirando}
            onClick={() => setConfirmando(false)}
          >
            Voltar
          </Button>
        </>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className={cn(
            BOTAO_GIZ,
            "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100"
          )}
          onClick={() => setConfirmando(true)}
        >
          <Eraser className="h-4 w-4" />
          Retirar
        </Button>
      )}
    </div>
  );
}

function Frase({ item, indice, semAnimacao, onRetirar }) {
  const lotacao = formatarLotacao(item);
  const { escrita } = item;

  return (
    <figure
      style={{
        rotate: `${escrita.inclinacao}deg`,
        marginTop: escrita.topo,
        marginLeft: escrita.recuo,
      }}
      className={cn(escrita.fonte, escrita.cor, "group w-full min-w-0", escrita.largura)}
    >
      <motion.div
        initial={semAnimacao ? false : { clipPath: "inset(-20% 100% -20% -5%)" }}
        animate={{ clipPath: "inset(-20% -5% -20% -5%)" }}
        transition={{ delay: 0.2 + indice * 0.18, duration: 1.1, ease: "easeInOut" }}
        style={TRACO_GIZ}
      >
        <blockquote className={cn("leading-snug break-words", escrita.tamanho)}>
          “{item.frase}”
        </blockquote>
        <figcaption className={cn("mt-2 text-lg leading-tight", escrita.assinatura)}>
          — {item.autor}
          {lotacao && <span className="block text-base opacity-80">{lotacao}</span>}
        </figcaption>
      </motion.div>
      {onRetirar && <Retirar onRetirar={() => onRetirar(item.id)} />}
    </figure>
  );
}

function Mensagem({ children }) {
  return (
    <div
      className={cn(
        fonteGiz.className,
        "flex min-h-56 flex-col items-center justify-center gap-3 text-center text-2xl text-[#f6f5ee]"
      )}
    >
      {children}
    </div>
  );
}

export function Lousa() {
  const { apiFetch } = useApiAuth();
  const semAnimacao = useReducedMotion();
  const [lousa, setLousa] = useState(null);
  const [erro, setErro] = useState(false);
  const [escrevendo, setEscrevendo] = useState(false);
  const [aprovando, setAprovando] = useState(false);

  // Sorteado uma vez por frase: aprovar ou retirar não embaralha o que já está escrito
  const escritasRef = useRef(new Map());

  const carregar = useCallback(() => {
    apiFetch("/api/home/frases-lousa", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((dados) => {
        const escritas = escritasRef.current;
        const frases = dados.frases
          .map((item) => {
            const escrita = escritas.get(item.id) ?? sortearEscrita(item.frase, escritas.size);
            escritas.set(item.id, escrita);
            return { ...item, escrita };
          })
          .sort((a, b) => a.escrita.ordem - b.escrita.ordem);

        setLousa({ ...dados, frases });
        setErro(false);
      })
      .catch(() => setErro(true));
  }, [apiFetch]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function retirar(id) {
    try {
      const res = await apiFetch(`/api/home/frases-lousa?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível retirar a frase.");
      toast.success("Frase retirada da lousa.");
    } catch (error) {
      toast.error(error.message);
    }
    carregar();
  }

  const frases = lousa?.frases || [];
  const minhas = lousa?.minhasPendentes || 0;

  return (
    <section data-tour="home-lousa" aria-labelledby="titulo-lousa">
      {/* Moldura de madeira */}
      <div className="rounded-2xl bg-linear-to-br from-[#8b603d] via-[#6a452a] to-[#4a2f1c] p-2.5 shadow-xl sm:p-3.5">
        <div
          className={cn(
            SUPERFICIE_LOUSA,
            "rounded-lg px-5 py-6 shadow-[inset_0_0_40px_rgba(0,0,0,0.55)] sm:px-8"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2
              id="titulo-lousa"
              style={TRACO_GIZ}
              className={cn(fonteTitulo.className, "text-3xl text-[#f6f5ee] sm:text-4xl")}
            >
              Lousa da equipe
            </h2>

            <div className="flex flex-wrap gap-2">
              {lousa?.podeAprovar && (
                <Button
                  data-tour="home-lousa-aprovar"
                  variant="ghost"
                  size="sm"
                  className={BOTAO_GIZ}
                  onClick={() => setAprovando(true)}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Aprovar frases
                  {lousa.totalPendentes > 0 && (
                    <span className="rounded-full bg-amber-200 px-1.5 text-xs font-semibold tabular-nums text-zinc-950">
                      {lousa.totalPendentes}
                    </span>
                  )}
                </Button>
              )}
              <Button
                data-tour="home-lousa-escrever"
                variant="ghost"
                size="sm"
                className={BOTAO_GIZ}
                onClick={() => setEscrevendo(true)}
              >
                <PencilLine className="h-4 w-4" />
                Escrever na lousa
              </Button>
            </div>
          </div>

          <div className="mt-6">
            {!lousa && !erro && <Mensagem>Pegando o giz...</Mensagem>}

            {!lousa && erro && (
              <Mensagem>
                Não deu para ler a lousa agora.
                <Button variant="ghost" size="sm" className={BOTAO_GIZ} onClick={carregar}>
                  Tentar de novo
                </Button>
              </Mensagem>
            )}

            {lousa && frases.length === 0 && (
              <Mensagem>A lousa está limpa. Que tal escrever a primeira frase?</Mensagem>
            )}

            {frases.length > 0 && (
              <div className="flex min-h-56 flex-wrap content-start items-start justify-around gap-x-8 gap-y-8 py-4">
                {frases.map((item, indice) => (
                  <Frase
                    key={item.id}
                    item={item}
                    indice={indice}
                    semAnimacao={semAnimacao}
                    onRetirar={lousa.podeAprovar ? retirar : undefined}
                  />
                ))}
              </div>
            )}
          </div>

          {minhas > 0 && (
            <p className={cn(fonteGiz.className, "mt-6 text-lg text-white/70")}>
              {minhas === 1
                ? "Você tem 1 frase aguardando aprovação."
                : `Você tem ${minhas} frases aguardando aprovação.`}
            </p>
          )}
        </div>

        {/* Aparador com os gizes e o apagador */}
        <div aria-hidden="true" className="flex items-end gap-2 px-6 pt-2.5">
          <span className="h-2 w-10 -rotate-2 rounded-full bg-[#f6f5ee]" />
          <span className="h-2 w-7 rotate-3 rounded-full bg-amber-200" />
          <span className="h-2 w-9 rounded-full bg-pink-200" />
          <span className="h-2 w-6 -rotate-3 rounded-full bg-sky-200" />
          <span className="ml-auto h-4 w-16 rounded-sm border-t-[6px] border-amber-600 bg-zinc-800" />
        </div>
      </div>

      <LousaEscreverDialog
        open={escrevendo}
        onOpenChange={setEscrevendo}
        onEnviada={carregar}
      />
      <LousaAprovacaoSheet open={aprovando} onOpenChange={setAprovando} onMudou={carregar} />
    </section>
  );
}
