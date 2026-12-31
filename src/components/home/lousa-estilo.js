import {
  Fredericka_the_Great,
  Gloria_Hallelujah,
  Gochi_Hand,
  Schoolbell,
  Shadows_Into_Light,
} from "next/font/google";

export const fonteTitulo = Fredericka_the_Great({ subsets: ["latin"], weight: "400" });
export const fonteGiz = Schoolbell({ subsets: ["latin"], weight: "400" });
const fonteGochi = Gochi_Hand({ subsets: ["latin"], weight: "400" });
const fonteGloria = Gloria_Hallelujah({ subsets: ["latin"], weight: "400" });
const fonteShadows = Shadows_Into_Light({ subsets: ["latin"], weight: "400" });

// Letras diferentes dão a impressão de que cada frase foi escrita por uma pessoa
export const FONTES_FRASE = [fonteGiz, fonteGochi, fonteGloria, fonteShadows].map(
  (fonte) => fonte.className
);

// Ruído que "fura" o traço e dá a textura granulada do giz
const RUIDO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2 2.05'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export const TRACO_GIZ = {
  maskImage: RUIDO,
  WebkitMaskImage: RUIDO,
  textShadow: "0 0 1px currentColor, 0 0 8px rgba(255,255,255,0.14)",
};

export const CORES_GIZ = [
  "text-[#f6f5ee]",
  "text-amber-200",
  "text-sky-200",
  "text-pink-200",
  "text-emerald-200",
  "text-orange-200",
];

// Lousa verde no tema claro e quase preta no escuro, para o giz contrastar nos dois
export const SUPERFICIE_LOUSA =
  "bg-[#2c4a3b] dark:bg-[#14201a] bg-[radial-gradient(ellipse_at_18%_22%,rgba(255,255,255,0.09),transparent_42%),radial-gradient(ellipse_at_82%_74%,rgba(255,255,255,0.07),transparent_46%),radial-gradient(ellipse_at_55%_8%,rgba(255,255,255,0.04),transparent_35%)]";
