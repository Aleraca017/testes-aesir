"use client";

import React from "react";
import { motion } from "framer-motion";
import { Activity, HatGlasses, Newspaper, RadioTower, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { SPELL_STEP } from "@/hooks/use-login-intro";

const NEUTRAL = "text-zinc-700 dark:text-zinc-300";
const NEUTRAL_NODE = "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950";

// Cores por área seguem o padrão do projeto; os demais serviços ficam neutros.
// A ordem acompanha as letras de AESIR na trilha da intro.
const SERVICES = [
  {
    title: "Telecomunicações",
    description: "Sites, acessos de técnicos, manutenções, furtos e plantão.",
    icon: RadioTower,
    color: "text-blue-600 dark:text-blue-400",
    node: "bg-blue-600 text-white",
  },
  {
    title: "Sindicâncias",
    description: "Abertura, tratativa e metas dos casos apurados.",
    icon: HatGlasses,
    color: "text-red-600 dark:text-red-400",
    node: "bg-red-600 text-white",
  },
  {
    title: "Operação",
    description: "Escalas, turnos e trocas das equipes.",
    icon: Activity,
    color: "text-amber-600 dark:text-amber-400",
    node: "bg-amber-500 text-zinc-950",
  },
  {
    title: "Webmonitoramento",
    description: "Publicações em tempo real e análise de sentimento.",
    icon: Newspaper,
    color: NEUTRAL,
    node: NEUTRAL_NODE,
  },
  {
    title: "Atendimento ao cliente",
    description: "Solicitações acompanhadas etapa por etapa.",
    icon: Ticket,
    color: NEUTRAL,
    node: NEUTRAL_NODE,
  },
];

export function LoginServices({ className }) {
  return (
    <ul
      data-tour="login-modulos"
      aria-label="Serviços do sistema"
      className={cn("w-full max-w-lg flex-col", className)}
    >
      {SERVICES.map(({ title, description, icon: Icon, color }) => (
        <li
          key={title}
          className="flex gap-3 border-t border-zinc-200 py-3 dark:border-zinc-800"
        >
          <Icon aria-hidden="true" className={cn("mt-0.5 h-4 w-4 shrink-0", color)} />
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              {description}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const EASE_OUT = [0.22, 1, 0.36, 1];

const rise = (delay) => ({
  initial: { opacity: 0, transform: "translateY(14px)" },
  animate: { opacity: 1, transform: "translateY(0px)" },
  transition: { delay, duration: 0.8, ease: EASE_OUT },
});

/** Trecho da trilha que liga o ponto anterior a este. */
function TrailLink({ axis, active, delay, className }) {
  return (
    <span className={cn("absolute bg-zinc-200 dark:bg-zinc-800", className)}>
      <motion.span
        className={cn(
          "absolute inset-0 bg-zinc-900 dark:bg-zinc-100",
          axis === "scaleX" ? "origin-left" : "origin-top"
        )}
        initial={{ transform: `${axis}(0)` }}
        animate={{ transform: `${axis}(${active ? 1 : 0})` }}
        transition={{ delay, duration: 0.55, ease: [0.45, 0, 0.35, 1] }}
      />
    </span>
  );
}

/**
 * Trilha de serviços da intro longa: os pontos aparecem vazios junto com as
 * letras e cada um acende quando a letra correspondente acende.
 */
export function IntroTrail({ spelling }) {
  return (
    <motion.ul
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      transition={{ delay: 0.5, duration: 0.6 }}
      className="pointer-events-none absolute inset-x-0 top-[calc(50%+1rem)] mx-auto flex w-fit flex-col px-4 sm:grid sm:w-full sm:max-w-4xl sm:grid-cols-5"
    >
      {SERVICES.map(({ title, description, icon: Icon, node }, index) => {
        const delay = index * SPELL_STEP;
        const linkDelay = Math.max(delay - 0.5, 0);

        return (
          <li
            key={title}
            className="relative flex h-14 items-center gap-3 sm:h-auto sm:flex-col sm:gap-0 sm:px-1 sm:text-center [@media(max-height:740px)]:h-11 sm:[@media(max-height:740px)]:h-auto"
          >
            {index > 0 && (
              <>
                <TrailLink
                  axis="scaleY"
                  active={spelling}
                  delay={linkDelay}
                  className="bottom-1/2 left-[18px] h-full w-1 sm:hidden"
                />
                <TrailLink
                  axis="scaleX"
                  active={spelling}
                  delay={linkDelay}
                  className="right-1/2 top-[18px] hidden h-1 w-full sm:block"
                />
              </>
            )}

            <span className="relative z-10 h-10 w-10 shrink-0 rounded-full border-4 border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-black">
              <motion.span
                className={cn("absolute -inset-1 flex items-center justify-center rounded-full", node)}
                initial={{ opacity: 0, transform: "scale(0.3)" }}
                animate={{
                  opacity: spelling ? 1 : 0,
                  transform: `scale(${spelling ? 1 : 0.3})`,
                }}
                transition={{ delay, duration: 0.55, ease: [0.34, 1.4, 0.64, 1] }}
              >
                <Icon aria-hidden="true" className="h-4 w-4" />
              </motion.span>
            </span>

            <motion.div
              initial={{ opacity: 0, transform: "translateY(8px)" }}
              animate={{
                opacity: spelling ? 1 : 0,
                transform: `translateY(${spelling ? 0 : 8}px)`,
              }}
              transition={{ delay: delay + 0.12, duration: 0.6, ease: EASE_OUT }}
              className="sm:mt-3"
            >
              <p className="text-sm font-semibold leading-tight text-zinc-950 dark:text-zinc-50">
                {title}
              </p>
              <p className="mt-1 max-w-56 text-xs leading-snug text-zinc-600 dark:text-zinc-400 [@media(max-height:740px)]:hidden sm:[@media(max-height:740px)]:block">
                {description}
              </p>
            </motion.div>
          </li>
        );
      })}
    </motion.ul>
  );
}

/** Última etapa da intro longa: boas-vindas. */
export function IntroWelcome() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(50%+5rem)] flex flex-col items-center px-6 text-center">
      <motion.p
        {...rise(0.45)}
        className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 lg:text-3xl"
      >
        Bem-vindo ao AESIR
      </motion.p>
      <motion.p {...rise(0.7)} className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Avaliação, inteligência e resposta em um só sistema.
      </motion.p>
    </div>
  );
}
