// Converte o `rating` do legado para os campos de rating do AESIR (ver src/lib/agente-rating-server.js).
//
// Legado : porUen.NID = { total: <qtd>, soma, criterios: { agilidade: { total: <qtd>, soma } } }
// AESIR  : ratingPorUen.NID = { total: <soma>, quantidade, perguntas: { p1: { total: <soma>, quantidade } } }

import { chaveNome } from "./normalizar.mjs";

const PALAVRAS_DE_LIGACAO = new Set(["a", "o", "com", "da", "de", "do", "das", "dos", "em", "na", "no"]);

// Critérios da NST que o AESIR escreve com outras palavras.
const CRITERIOS_RENOMEADOS = {
  "obtencao material": "obtencao material relevante",
  "simular personalidades": "simulacao personalidade",
};

// "Qualidade dos registros" (pergunta do AESIR) == "qualidade_registros" (critério do legado)
export const chaveCriterio = (valor) => {
  const chave = chaveNome(String(valor).replace(/_/g, " "))
    .split(" ")
    .filter((palavra) => !PALAVRAS_DE_LIGACAO.has(palavra))
    .join(" ");
  return CRITERIOS_RENOMEADOS[chave] ?? chave;
};

const arredondar = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

const chaveUen = (nome) =>
  chaveNome(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

/**
 * `configs`: documentos de `config_rating_uens` ({ id, uenNome, perguntas }).
 * Qualquer item em `problemas` significa que alguma nota ficaria de fora.
 */
export function converterRating(rating, configs) {
  const problemas = [];
  const porUen = {};
  const atualizadoEm = rating.ultimaAvaliacaoEm ?? null;
  let avaliacoesPorUen = 0;

  for (const [sigla, dados] of Object.entries(rating.porUen || {})) {
    const chave = chaveUen(sigla);
    const config = configs.find((c) => chaveUen(c.uenNome) === chave);
    if (!config) {
      problemas.push(`UEN ${sigla} sem perguntas em config_rating_uens`);
      continue;
    }

    const perguntas = {};
    for (const [criterio, nota] of Object.entries(dados.criterios || {})) {
      const pergunta = config.perguntas.find(
        (p) => chaveCriterio(p.rotuloCurto) === chaveCriterio(criterio)
      );
      if (!pergunta) {
        problemas.push(`UEN ${sigla}: critério ${criterio} sem pergunta correspondente`);
        continue;
      }
      perguntas[pergunta.id] = {
        total: arredondar(nota.soma),
        quantidade: nota.total,
        rotuloCurto: pergunta.rotuloCurto,
        pergunta: pergunta.pergunta,
      };
    }

    avaliacoesPorUen += dados.total || 0;
    porUen[chave] = {
      uenId: config.id,
      uenNome: config.uenNome,
      total: arredondar(dados.soma),
      quantidade: dados.total,
      perguntas,
      atualizadoEm,
    };
  }

  if (avaliacoesPorUen !== rating.totalAvaliacoes) {
    problemas.push(`total geral ${rating.totalAvaliacoes} difere da soma das UENs ${avaliacoesPorUen}`);
  }

  return {
    problemas,
    campos: {
      ratingTotal: arredondar(rating.somaNotas),
      ratingQuantidade: rating.totalAvaliacoes,
      ratingPorUen: porUen,
      ratingAtualizadoEm: atualizadoEm,
    },
  };
}
