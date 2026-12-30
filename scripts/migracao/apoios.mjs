// Migra inteligencia-odeen `apoios` -> AESIR `agentes_campo`.
//
//   node scripts/migracao/apoios.mjs                      simulação de tudo (não grava)
//   node scripts/migracao/apoios.mjs --amostra            simulação com 2 documentos de cada formato antigo
//   node scripts/migracao/apoios.mjs --amostra --gravar   grava a amostra
//   node scripts/migracao/apoios.mjs --ids=abc,def        apenas os ids informados
//
// O id do documento é mantido, porque as outras coleções antigas apontam para ele (apoioId).
// Documentos que já existem no destino nunca são sobrescritos, então pode rodar de novo.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { GeoPoint } from "firebase-admin/firestore";
import { conectar, RAIZ } from "./lib/conexao.mjs";
import {
  carregarMunicipios,
  chaveNome,
  normalizarTelefone,
  resolverLocal,
  separarCidade,
  texto,
  ufDeclarada,
} from "./lib/normalizar.mjs";
import { converterRating } from "./lib/rating.mjs";

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const amostra = argumentos.includes("--amostra");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find(
  (a) => a !== "--gravar" && a !== "--amostra" && !a.startsWith("--ids=")
);
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const pontoValido = (valor) => (valor instanceof GeoPoint ? valor : null);
const noBrasil = (p) =>
  p.latitude >= -34 && p.latitude <= 6 && p.longitude >= -75 && p.longitude <= -28;

function converter(doc, contexto) {
  const antigo = doc.data();
  const ponto = pontoValido(antigo.geopoint);
  const telefone = normalizarTelefone(antigo.telefone);
  const local = resolverLocal({
    cidadeBruta: antigo.cidade,
    ufCampo: antigo.uf,
    ponto,
    municipios: contexto.municipios,
    referencias: contexto.referencias,
  });

  const avisos = [...local.avisos];
  if (telefone.aviso) avisos.push(telefone.aviso);
  if (!ponto) avisos.push("sem_localizacao");
  else if (!noBrasil(ponto)) avisos.push("localizacao_fora_do_brasil");

  const nome = texto(antigo.nome);
  if (!nome) avisos.push("sem_nome");

  const novo = {
    nome,
    nomeGrupo: "",
    telefone: telefone.valor,
    chavePix: texto(antigo.chavePix ?? antigo.pix),
    localizacao: ponto,
    cidade: local.cidade,
    uf: local.uf,
    pais: "Brasil",
    observacoes: typeof antigo.observacao === "string" ? antigo.observacao.trim() : "",
    ativo: true,
    criadoEm: antigo.criadoEm ?? antigo.createdAt ?? doc.createTime,
    atualizadoEm: doc.updateTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };
  if (antigo.rating) {
    const { campos, problemas } = converterRating(antigo.rating, contexto.configsRating);
    Object.assign(novo, campos);
    if (problemas.length) avisos.push("rating_sem_correspondencia");
  }

  return { id: doc.id, avisos, antigo, novo };
}

/** Até 2 documentos (o mais antigo e o mais novo) de cada combinação de campos. */
function selecionarAmostra(docs) {
  const formatos = new Map();
  for (const doc of docs) {
    const formato = Object.keys(doc.data()).sort().join(",");
    if (!formatos.has(formato)) formatos.set(formato, []);
    formatos.get(formato).push(doc);
  }
  return [...formatos.values()].flatMap((grupo) => {
    grupo.sort((a, b) => a.createTime.toMillis() - b.createTime.toMillis());
    return grupo.length > 1 ? [grupo[0], grupo.at(-1)] : grupo;
  });
}

function celulaCsv(valor) {
  let s = String(valor ?? "");
  if (/^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function salvarRelatorio(itens) {
  const pasta = resolve(RAIZ, "scripts/migracao/saida");
  mkdirSync(pasta, { recursive: true });
  const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
  const base = resolve(pasta, `apoios-${carimbo}`);

  writeFileSync(
    `${base}.json`,
    JSON.stringify(
      itens,
      (_, v) => (v && typeof v.toDate === "function" ? v.toDate().toISOString() : v),
      2
    )
  );

  const cabecalho = [
    "id", "acao", "nome", "cidade_antiga", "uf_antiga", "cidade_nova", "uf_nova",
    "telefone_antigo", "telefone_novo", "avisos",
  ];
  const linhas = itens
    .filter((i) => i.avisos.length)
    .map((i) =>
      [
        i.id, i.acao, i.novo.nome, i.antigo.cidade, i.antigo.uf, i.novo.cidade, i.novo.uf,
        i.antigo.telefone, i.novo.telefone, i.avisos.join(" | "),
      ].map(celulaCsv).join(";")
    );
  writeFileSync(`${base}-revisar.csv`, `\uFEFF${[cabecalho.join(";"), ...linhas].join("\r\n")}`);
  return base;
}

const contar = (lista) =>
  Object.fromEntries(
    [...lista.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

async function main() {
  const { legado, destino, nomeOrigem, nomeDestino } = conectar();
  console.log(`Origem : ${nomeOrigem} -> apoios`);
  console.log(`Destino: ${nomeDestino} -> agentes_campo`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, atuais, municipios, rating] = await Promise.all([
    legado.collection("apoios").get(),
    destino.collection("agentes_campo").get(),
    carregarMunicipios(),
    destino.collection("config_rating_uens").get(),
  ]);
  const configsRating = rating.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Só serve de referência quem tem cidade que realmente existe na UF declarada.
  const referencias = antigos.docs.flatMap((doc) => {
    const d = doc.data();
    const uf = ufDeclarada(d.cidade, d.uf);
    const ponto = pontoValido(d.geopoint);
    const confere = municipios.get(uf)?.has(chaveNome(separarCidade(d.cidade).nome));
    return confere && ponto && noBrasil(ponto) ? [{ uf, ponto }] : [];
  });

  let selecionados = antigos.docs;
  if (ids) selecionados = selecionados.filter((d) => ids.includes(d.id));
  if (amostra) selecionados = selecionarAmostra(selecionados);

  const repetidos = contar(antigos.docs.map((d) => chaveNome(d.data().nome)));
  const existentes = new Set(atuais.docs.map((d) => d.id));
  // Cadastros feitos direto no AESIR (id que não veio do legado) podem ser a mesma pessoa.
  const idsAntigos = new Set(antigos.docs.map((d) => d.id));
  const nativos = atuais.docs.filter((d) => !idsAntigos.has(d.id)).map((d) => d.data());
  const nomesNativos = new Set(nativos.map((d) => chaveNome(d.nome)));
  const telefonesNativos = new Set(nativos.map((d) => d.telefone).filter(Boolean));

  const itens = selecionados.map((doc) => {
    const item = converter(doc, { municipios, referencias, configsRating });
    if (repetidos[chaveNome(item.novo.nome)] > 1) item.avisos.push("nome_repetido_no_legado");
    if (nomesNativos.has(chaveNome(item.novo.nome)) || telefonesNativos.has(item.novo.telefone)) {
      item.avisos.push("possivel_duplicado_no_aesir");
    }
    // Sem como converter as notas, o documento fica para uma próxima execução.
    const pendente = !item.novo.nome || item.avisos.includes("rating_sem_correspondencia");
    item.acao = existentes.has(item.id) ? "ja_existe" : pendente ? "ignorado" : "criar";
    return item;
  });

  const criar = itens.filter((i) => i.acao === "criar");
  console.log(`\nLidos no legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));

  const base = salvarRelatorio(itens);
  console.log(`\nRelatório: ${base}.json`);
  console.log(`Revisar  : ${base}-revisar.csv`);

  if (!gravar) return;

  const colecao = destino.collection("agentes_campo");
  for (let i = 0; i < criar.length; i += 400) {
    const lote = destino.batch();
    for (const item of criar.slice(i, i + 400)) lote.create(colecao.doc(item.id), item.novo);
    await lote.commit();
    console.log(`Gravados ${Math.min(i + 400, criar.length)}/${criar.length}`);
  }
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
