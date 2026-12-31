"use client";

import { useEffect, useState } from "react";

const SEEN_KEY = "aesir_intro_vista";

// Intervalo entre uma letra e a próxima; a trilha de serviços segue o mesmo passo (s)
export const SPELL_STEP = 1.1;

// Etapas de cada versão da intro e quanto cada uma dura (ms)
const TIMELINES = {
  // Primeira visita: monta o logo, abre as letras com a trilha de serviços e dá as boas-vindas
  long: [
    ["mark", 2900],
    ["letters", 1500],
    ["spell", 6600],
    ["welcome", 3000],
  ],
  // Próximas visitas: só o logo e as letras
  short: [
    ["mark", 1900],
    ["letters", 2300],
  ],
};

function hasSeenIntro() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markIntroAsSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // sem storage (modo restrito) a intro longa volta a aparecer
  }
}

/** Controla a intro do login: idle -> etapas da versão -> done. */
export function useLoginIntro() {
  // instant: quem pede menos movimento no sistema vai direto para a tela final
  const [intro, setIntro] = useState({ variant: null, step: "idle", instant: false });
  const { variant, step } = intro;

  useEffect(() => {
    if (step === "done") {
      if (variant) markIntroAsSeen();
      return undefined;
    }

    const timeline = TIMELINES[variant] || [];
    const index = timeline.findIndex(([name]) => name === step);

    const advance = () => {
      if (step === "idle") {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          setIntro({ variant: null, step: "done", instant: true });
          return;
        }
        const next = hasSeenIntro() ? "short" : "long";
        setIntro({ variant: next, step: TIMELINES[next][0][0], instant: false });
        return;
      }
      const following = timeline[index + 1]?.[0] || "done";
      setIntro((current) => ({ ...current, step: following }));
    };

    const timer = window.setTimeout(advance, timeline[index]?.[1] ?? 0);
    return () => window.clearTimeout(timer);
  }, [variant, step]);

  return intro;
}
