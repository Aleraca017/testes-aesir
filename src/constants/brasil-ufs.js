export const BRASIL_UFS = [
  { value: "AC", sigla: "AC", nome: "Acre", label: "AC — Acre" },
  { value: "AL", sigla: "AL", nome: "Alagoas", label: "AL — Alagoas" },
  { value: "AP", sigla: "AP", nome: "Amapá", label: "AP — Amapá" },
  { value: "AM", sigla: "AM", nome: "Amazonas", label: "AM — Amazonas" },
  { value: "BA", sigla: "BA", nome: "Bahia", label: "BA — Bahia" },
  { value: "CE", sigla: "CE", nome: "Ceará", label: "CE — Ceará" },
  { value: "DF", sigla: "DF", nome: "Distrito Federal", label: "DF — Distrito Federal" },
  { value: "ES", sigla: "ES", nome: "Espírito Santo", label: "ES — Espírito Santo" },
  { value: "GO", sigla: "GO", nome: "Goiás", label: "GO — Goiás" },
  { value: "MA", sigla: "MA", nome: "Maranhão", label: "MA — Maranhão" },
  { value: "MT", sigla: "MT", nome: "Mato Grosso", label: "MT — Mato Grosso" },
  { value: "MS", sigla: "MS", nome: "Mato Grosso do Sul", label: "MS — Mato Grosso do Sul" },
  { value: "MG", sigla: "MG", nome: "Minas Gerais", label: "MG — Minas Gerais" },
  { value: "PA", sigla: "PA", nome: "Pará", label: "PA — Pará" },
  { value: "PB", sigla: "PB", nome: "Paraíba", label: "PB — Paraíba" },
  { value: "PR", sigla: "PR", nome: "Paraná", label: "PR — Paraná" },
  { value: "PE", sigla: "PE", nome: "Pernambuco", label: "PE — Pernambuco" },
  { value: "PI", sigla: "PI", nome: "Piauí", label: "PI — Piauí" },
  { value: "RJ", sigla: "RJ", nome: "Rio de Janeiro", label: "RJ — Rio de Janeiro" },
  { value: "RN", sigla: "RN", nome: "Rio Grande do Norte", label: "RN — Rio Grande do Norte" },
  { value: "RS", sigla: "RS", nome: "Rio Grande do Sul", label: "RS — Rio Grande do Sul" },
  { value: "RO", sigla: "RO", nome: "Rondônia", label: "RO — Rondônia" },
  { value: "RR", sigla: "RR", nome: "Roraima", label: "RR — Roraima" },
  { value: "SC", sigla: "SC", nome: "Santa Catarina", label: "SC — Santa Catarina" },
  { value: "SP", sigla: "SP", nome: "São Paulo", label: "SP — São Paulo" },
  { value: "SE", sigla: "SE", nome: "Sergipe", label: "SE — Sergipe" },
  { value: "TO", sigla: "TO", nome: "Tocantins", label: "TO — Tocantins" },
];

export const BRASIL_UF_SET = new Set(BRASIL_UFS.map((uf) => uf.value));

export function normalizeUf(raw) {
  if (typeof raw !== "string") return "";
  const upper = raw.trim().toUpperCase();
  return BRASIL_UF_SET.has(upper) ? upper : "";
}
