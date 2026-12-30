// Grava relatórios e cópias em scripts/migracao/saida (fora do git e do deploy).
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { RAIZ } from "./conexao.mjs";

export function salvar(prefixo, conteudo) {
  const pasta = resolve(RAIZ, "scripts/migracao/saida");
  mkdirSync(pasta, { recursive: true });
  const arquivo = resolve(pasta, `${prefixo}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(
    arquivo,
    JSON.stringify(conteudo, (_, v) => (typeof v?.toDate === "function" ? v.toDate().toISOString() : v), 2)
  );
  return arquivo;
}
