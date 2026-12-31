// Limites da frase da lousa, usados pelo formulário e validados de novo na API.
export const FRASE_MIN = 3;
export const FRASE_MAX = 160;

export function normalizarFrase(valor) {
  return typeof valor === "string" ? valor.replace(/\s+/g, " ").trim() : "";
}

export function formatarLotacao({ uen, diretoria } = {}) {
  return [uen, diretoria].filter(Boolean).join(" - ");
}
