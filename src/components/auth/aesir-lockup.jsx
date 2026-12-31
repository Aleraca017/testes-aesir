"use client";

import React, { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { SPELL_STEP } from "@/hooks/use-login-intro";

const EASE_OUT = [0.22, 1, 0.36, 1];
const EASE_FLOW = [0.45, 0, 0.35, 1];
const EASE_POP = [0.34, 1.4, 0.64, 1];
const GLIDE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

// Geometria de public/logos/AESIR.png (1024x1024): [x, y, raio, início em segundos]
const NODES = {
  core: [512, 506, 109, 0],
  top: [512, 244, 76, 0.6],
  upperRight: [738, 376, 76, 0.66],
  lowerLeft: [286, 636, 76, 0.72],
  bottom: [512, 768, 76, 0.78],
  topTip: [512, 56, 54, 1.04],
  upperLeft: [286, 376, 76, 1.08],
  rightTip: [902, 281, 54, 1.12],
  elbow: [902, 512, 54, 1.16],
  lowerTip: [122, 731, 54, 1.2],
  lowerRight: [738, 636, 76, 1.24],
  bottomTip: [512, 968, 54, 1.28],
  leftTip: [122, 281, 54, 1.45],
  elbowTip: [902, 731, 54, 1.5],
};

// Ligações: [origem, destino, início]. Os tempos se sobrepõem para nada parar no meio
const LINKS = [
  ["core", "top", 0.2],
  ["core", "upperRight", 0.26],
  ["core", "lowerLeft", 0.32],
  ["core", "bottom", 0.38],
  ["top", "topTip", 0.64],
  ["top", "upperLeft", 0.68],
  ["top", "upperRight", 0.7],
  ["upperRight", "rightTip", 0.72],
  ["upperRight", "elbow", 0.76],
  ["lowerLeft", "lowerTip", 0.8],
  ["bottom", "lowerRight", 0.84],
  ["bottom", "bottomTip", 0.88],
  ["upperLeft", "leftTip", 1.08],
  ["elbow", "elbowTip", 1.14],
];

const LINK_WIDTH = 44;
const BUILD_SECONDS = 2.15;

// Recorte de cada letra dentro do seu PNG, para que todas fiquem com a mesma altura
const LETTERS = [
  { letter: "A", word: "Advanced", size: [182, 121], crop: [11, 9, 163, 105] },
  { letter: "E", word: "Evaluation", size: [155, 120], crop: [9, 8, 141, 105] },
  { letter: "S", word: "System", size: [169, 118], crop: [4, 6, 161, 105] },
  { letter: "I", word: "Intelligence", size: [32, 117], crop: [5, 7, 21, 105] },
  { letter: "R", word: "Response", size: [144, 116], crop: [3, 5, 141, 105] },
];

const percent = (value) => `${(value / 1024) * 100}%`;

/**
 * Logo principal montado do centro para fora. Durante a montagem são formas
 * simples (animadas pela GPU); ao terminar, entra o próprio AESIR.png.
 */
function AesirMark({ active, instant, speed }) {
  const timing = (delay, duration, ease) => ({
    delay: delay * speed,
    duration: duration * speed,
    ease,
  });

  return (
    <div className="relative h-full w-full">
      {!instant && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: active ? 0 : 1 }}
          transition={timing(BUILD_SECONDS + 0.3, 0.01)}
          className="absolute inset-0"
        >
          <motion.div
            initial={{ transform: "rotate(-60deg) scale(0.8)" }}
            animate={{ transform: active ? "rotate(0deg) scale(1)" : "rotate(-60deg) scale(0.8)" }}
            transition={timing(0, BUILD_SECONDS, EASE_OUT)}
            className="absolute inset-0"
          >
            {LINKS.map(([from, to, delay]) => {
              const [x1, y1] = NODES[from];
              const [x2, y2] = NODES[to];
              const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

              return (
                <motion.span
                  key={`${from}-${to}`}
                  style={{
                    left: percent(x1),
                    top: percent(y1 - LINK_WIDTH / 2),
                    width: percent(Math.hypot(x2 - x1, y2 - y1)),
                    height: percent(LINK_WIDTH),
                  }}
                  className="absolute origin-left bg-black dark:bg-white"
                  initial={{ transform: `rotate(${angle}deg) scaleX(0)` }}
                  animate={{ transform: `rotate(${angle}deg) scaleX(${active ? 1 : 0})` }}
                  transition={timing(delay, 0.55, EASE_FLOW)}
                />
              );
            })}
            {Object.entries(NODES).map(([name, [cx, cy, r, delay]]) => (
              <motion.span
                key={name}
                style={{
                  left: percent(cx - r),
                  top: percent(cy - r),
                  width: percent(r * 2),
                  height: percent(r * 2),
                }}
                className="absolute rounded-full bg-black dark:bg-white"
                initial={{ transform: "scale(0)" }}
                animate={{ transform: `scale(${active ? 1 : 0})` }}
                transition={timing(delay, 0.65, EASE_POP)}
              />
            ))}
          </motion.div>
        </motion.div>
      )}

      <motion.div
        initial={instant ? false : { opacity: 0 }}
        animate={{ opacity: active ? 1 : 0 }}
        transition={timing(BUILD_SECONDS, 0.25)}
        className="absolute inset-0"
      >
        <Image
          src="/logos/AESIR.png"
          alt=""
          width={256}
          height={256}
          loading="eager"
          className="h-full w-full invert dark:invert-0"
        />
      </motion.div>
    </div>
  );
}

/** Letras de public/logos, cada uma com o seu significado logo abaixo. */
function AesirLetters({ visible, lit, spelling, instant }) {
  return (
    <div className="flex">
      {LETTERS.map(({ letter, word, size, crop }, index) => {
        const letterDelay = spelling ? index * SPELL_STEP : 0.3 + index * 0.09;
        const wordDelay = spelling ? index * SPELL_STEP + 0.15 : 0.55 + index * 0.09;
        const opacity = visible ? (lit ? 1 : 0.18) : 0;

        return (
          <div
            key={letter}
            className="flex w-[min(4.1rem,18vw)] flex-col items-center gap-2.5 sm:w-20 lg:w-[4.75rem] xl:w-[5.25rem] 2xl:w-24"
          >
            <motion.div
              initial={instant ? false : { opacity: 0, transform: "translateX(-28px)" }}
              animate={{ opacity, transform: `translateX(${visible ? 0 : -28}px)` }}
              transition={{ delay: letterDelay, duration: 0.8, ease: EASE_OUT }}
            >
              <svg
                viewBox={crop.join(" ")}
                style={{ aspectRatio: `${crop[2]} / ${crop[3]}` }}
                className="block h-7 invert dark:invert-0 sm:h-10 lg:h-8 xl:h-10 2xl:h-12"
              >
                <image href={`/logos/AESIR_${letter}.png`} width={size[0]} height={size[1]} />
              </svg>
            </motion.div>
            <motion.span
              initial={instant ? false : { opacity: 0, transform: "translateY(8px)" }}
              animate={{
                opacity: visible && lit ? 1 : 0,
                transform: `translateY(${visible && lit ? 0 : 8}px)`,
              }}
              transition={{ delay: wordDelay, duration: 0.6, ease: EASE_OUT }}
              className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400 sm:text-xs 2xl:text-sm"
            >
              {word}
            </motion.span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Logo + letras. O elemento mora na posição final do layout; durante a intro
 * ele é levado para o centro da tela e depois desliza de volta.
 */
export function AesirLockup({ variant, step, instant }) {
  const slotRef = useRef(null);
  const moverRef = useRef(null);
  const markRef = useRef(null);

  // O deslize usa transition de CSS em transform, que não depende da thread principal
  useLayoutEffect(() => {
    const slot = slotRef.current;
    const mover = moverRef.current;
    const mark = markRef.current;
    if (!slot || !mover || !mark || step === "idle") return;

    const place = (x, y, scale, duration) => {
      mover.style.transition = duration ? `transform ${duration}ms ${GLIDE_EASE}` : "none";
      mover.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    };

    if (step === "done") {
      place(0, 0, 1, instant ? 0 : 1200);
      return;
    }

    const rect = slot.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const toCenterX = viewportWidth / 2 - (rect.left + rect.width / 2);
    const toCenterY = window.innerHeight / 2 - (rect.top + rect.height / 2);

    if (step === "mark") {
      // Só o logo aparece nesta etapa, então é ele que fica no centro
      const zoom = 1.6;
      place(
        toCenterX - (mark.offsetLeft + mark.offsetWidth / 2 - rect.width / 2) * zoom,
        toCenterY - (mark.offsetTop + mark.offsetHeight / 2 - rect.height / 2) * zoom,
        zoom,
        0
      );
      return;
    }

    const scale = Math.min(1.25, (viewportWidth - 32) / rect.width);
    // Na intro longa o conjunto sobe para abrir espaço para a trilha e as boas-vindas
    let lift = 0;
    if (variant === "long") lift = step === "welcome" ? 48 : (rect.height * scale) / 2 + 20;
    place(toCenterX, toCenterY - lift, scale, 1200);
  }, [variant, step, instant]);

  const building = step !== "idle";
  const lettersVisible = step !== "idle" && step !== "mark";
  const lettersLit = variant !== "long" || ["spell", "welcome", "done"].includes(step);
  const playKey = instant ? "instant" : "play";

  return (
    <div
      ref={slotRef}
      data-tour="login-identidade"
      className={cn("relative z-30 w-fit", step !== "done" && "pointer-events-none")}
    >
      <h1 className="sr-only">AESIR: Advanced Evaluation System Intelligence Response</h1>
      <div
        ref={moverRef}
        aria-hidden="true"
        className="relative flex flex-col items-center gap-4 lg:flex-row lg:gap-5 2xl:gap-8"
      >
        <div
          ref={markRef}
          className="h-24 w-24 shrink-0 sm:h-28 sm:w-28 lg:h-20 lg:w-20 xl:h-28 xl:w-28 2xl:h-32 2xl:w-32"
        >
          <AesirMark
            key={playKey}
            active={building}
            instant={instant}
            speed={variant === "long" ? 1.3 : 0.85}
          />
        </div>
        <AesirLetters
          key={playKey}
          visible={lettersVisible}
          lit={lettersLit}
          spelling={step === "spell"}
          instant={instant}
        />
      </div>
    </div>
  );
}
