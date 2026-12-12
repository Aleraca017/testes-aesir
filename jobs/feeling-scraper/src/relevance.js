/**
 * Filtro de relevância local. O Google News trata a query como sugestão (acha termos em menus,
 * "leia também", sinônimos...), então conferimos a expressão no título + texto da matéria.
 *
 * Semântica (a mesma da query enviada ao Google): OR agrupa, AND liga os grupos.
 *   "roubo OR furto AND moto OR motocicleta AND eletrica"  =>  (roubo|furto) & (moto|motocicleta) & eletrica
 * Termo com espaço é frase exata. Sem acento e sem diferenciar maiúscula.
 */
const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const toWords = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

/** "roubo OR furto AND moto" -> [[["roubo"],["furto"]], [["moto"]]]  (grupos de termos; termo = lista de palavras) */
export function parseExpression(expressao) {
  const parts = String(expressao || "").trim().split(/\s+(AND|OR)\s+/);
  const groups = [[]];
  for (let i = 0; i < parts.length; i += 2) {
    const words = toWords(parts[i]);
    if (i > 0 && parts[i - 1] === "AND") groups.push([]);
    if (words.length) groups[groups.length - 1].push(words);
  }
  return groups.filter((g) => g.length);
}

/**
 * Palavra do texto casa com a do termo: igual, plural (s/es) ou, em termos longos, mesmo radical
 * (furto -> furtar/furtado; roubo -> roubado). Termos curtos (moto) só casam exatos/plural,
 * senão "moto" pegaria "motorista".
 */
function wordMatches(w, term) {
  if (w === term || w === `${term}s` || w === `${term}es`) return true;
  if (term.length < 5) return false;
  const stem = term.replace(/[aeo]$/, "");
  return stem.length >= 4 && w.startsWith(stem);
}

function termMatches(words, termWords) {
  const n = termWords.length;
  for (let i = 0; i + n <= words.length; i++) {
    let ok = true;
    for (let j = 0; j < n && ok; j++) ok = wordMatches(words[i + j], termWords[j]);
    if (ok) return true;
  }
  return false;
}

/** A expressão (já parseada) é satisfeita pelo texto? Todos os grupos precisam ter ao menos um termo presente. */
export function satisfies(parsed, text) {
  if (!parsed.length) return true;
  const words = toWords(text);
  return parsed.every((group) => group.some((term) => termMatches(words, term)));
}
