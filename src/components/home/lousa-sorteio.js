import { CORES_GIZ, FONTES_FRASE } from "./lousa-estilo";

const entre = (minimo, maximo) => minimo + Math.random() * (maximo - minimo);
const um = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Como uma frase será "escrita": ordem na lousa, inclinação, posição, letra, cor e tamanho.
// Letra e cor se revezam (pela contagem) para nenhuma dominar a lousa; o resto é sorteado.
// Frases longas inclinam menos e ficam mais largas, para não invadir as vizinhas.
export function sortearEscrita(frase, contagem) {
  const longa = frase.length > 90;

  return {
    ordem: Math.random(),
    inclinacao: entre(1.5, longa ? 3 : 7) * um([-1, 1]),
    topo: entre(0, 64),
    recuo: entre(0, 40),
    fonte: FONTES_FRASE[contagem % FONTES_FRASE.length],
    cor: CORES_GIZ[contagem % CORES_GIZ.length],
    tamanho: um(
      longa ? ["text-xl", "text-2xl"] : ["text-2xl", "text-[1.7rem]", "text-3xl", "text-4xl"]
    ),
    largura: longa ? "sm:w-[26rem]" : um(["sm:w-64", "sm:w-72", "sm:w-80"]),
    assinatura: um(["text-left", "text-center", "text-right"]),
  };
}
