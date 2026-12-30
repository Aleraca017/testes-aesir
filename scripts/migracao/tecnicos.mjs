// Migra técnicos de campo do inteligencia-odeen (default/tecnicos_campo) para o AESIR (centrais/tecnicos).
//
//   node scripts/migracao/tecnicos.mjs            simulação da amostra (20)
//   node scripts/migracao/tecnicos.mjs --gravar   grava a amostra
//   node scripts/migracao/tecnicos.mjs --todos    todos
//   node scripts/migracao/tecnicos.mjs --ids=a,b  apenas os ids informados
//
// O AESIR guarda documento e telefone sem pontuação e não aceita dois técnicos com o mesmo documento.
// Cadastros repetidos viram um só: fica o que tem mais movimentações e os ids dos outros vão em
// `legadoIds`, para os acessos que apontam para eles poderem ser religados depois. Nunca sobrescreve.

import { getFirestore } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20;

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => !["--gravar", "--todos"].includes(a) && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

// Mesmas regras de src/app/api/inteligencia/telecom/tecnicos/acessos/route.js.
const limparDocumento = (v) => String(v ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
const limparTelefone = (v) => String(v ?? "").replace(/\D/g, "");

function cpfValido(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  const digito = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

function converter(doc) {
  const antigo = doc.data();
  const novo = {
    nome: texto(antigo.nome),
    documento: limparDocumento(antigo.documento),
    telefone: limparTelefone(antigo.telefone),
    // O legado não guardava a data; vale a de criação do registro no Firestore.
    criadoEm: antigo.criadoEm ?? doc.createTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  const avisos = [];
  if (novo.documento.length !== 11) avisos.push("documento_nao_tem_11_caracteres");
  else if (!cpfValido(novo.documento)) avisos.push("documento_nao_confere_como_cpf");
  const invalido = !novo.nome || novo.documento.length < 5 || novo.telefone.length < 8;
  if (invalido) avisos.push("dados_insuficientes");

  return { id: doc.id, novo, avisos, invalido };
}

/** Junta os cadastros de mesmo documento em um só. */
async function unirRepetidos(itens, legado) {
  const porDocumento = new Map();
  for (const item of itens) {
    const chave = item.novo.documento || item.id;
    porDocumento.set(chave, [...(porDocumento.get(chave) || []), item]);
  }

  const repetidos = [...porDocumento.values()].filter((grupo) => grupo.length > 1);
  const candidatos = repetidos.flat().map((i) => i.id);
  const movimentacoes = new Map();
  for (let i = 0; i < candidatos.length; i += 30) {
    const lote = await legado
      .collection("movimentacao_tecnicos")
      .where("tecnicoId", "in", candidatos.slice(i, i + 30))
      .select("tecnicoId")
      .get();
    lote.forEach((d) => movimentacoes.set(d.data().tecnicoId, (movimentacoes.get(d.data().tecnicoId) || 0) + 1));
  }

  return [...porDocumento.values()].map((grupo) => {
    if (grupo.length === 1) return grupo[0];
    const [principal, ...outros] = [...grupo].sort(
      (a, b) =>
        (movimentacoes.get(b.id) || 0) - (movimentacoes.get(a.id) || 0) ||
        a.novo.criadoEm.toMillis() - b.novo.criadoEm.toMillis()
    );
    principal.novo.legadoIds = outros.map((o) => o.id);
    principal.avisos.push("cadastros_repetidos_unidos");
    if (new Set(grupo.map((i) => i.novo.telefone)).size > 1) principal.avisos.push("repetidos_com_telefones_diferentes");
    return principal;
  });
}

/** Os casos particulares primeiro; o resto espalhado pelos meses de cadastro. */
function selecionarAmostra(itens) {
  const escolhidos = new Set(itens.filter((i) => i.novo.legadoIds));
  const casos = [
    (i) => i.avisos.includes("documento_nao_tem_11_caracteres"),
    (i) => i.avisos.includes("documento_nao_confere_como_cpf"),
    (i) => i.novo.nome === i.novo.nome.toUpperCase(),
    (i) => i.novo.nome === i.novo.nome.toLowerCase(),
  ];
  for (const caso of casos) {
    const achado = itens.find((i) => !escolhidos.has(i) && caso(i));
    if (achado) escolhidos.add(achado);
  }

  const porMes = new Map();
  for (const item of [...itens].sort((a, b) => b.novo.criadoEm.toMillis() - a.novo.criadoEm.toMillis())) {
    if (escolhidos.has(item)) continue;
    const mes = item.novo.criadoEm.toDate().toISOString().slice(0, 7);
    porMes.set(mes, [...(porMes.get(mes) || []), item]);
  }
  const filas = [...porMes.values()];
  while (escolhidos.size < TAMANHO_AMOSTRA && filas.some((f) => f.length)) {
    for (const fila of filas) {
      if (escolhidos.size >= TAMANHO_AMOSTRA) break;
      const item = fila.shift();
      if (item) escolhidos.add(item);
    }
  }
  return [...escolhidos];
}

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

async function main() {
  const { legado, appDestino, nomeOrigem, nomeDestino } = conectar();
  const centrais = getFirestore(appDestino, "centrais");
  const colecao = centrais.collection("tecnicos");

  console.log(`Origem : ${nomeOrigem} / tecnicos_campo`);
  console.log(`Destino: ${nomeDestino.split(" / ")[0]} / centrais / tecnicos`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, atuais] = await Promise.all([
    legado.collection("tecnicos_campo").get(),
    colecao.select("documento").get(),
  ]);
  const idsAtuais = new Set(atuais.docs.map((d) => d.id));
  const documentosAtuais = new Set(atuais.docs.map((d) => limparDocumento(d.data().documento)));

  let itens = await unirRepetidos(antigos.docs.map(converter), legado);
  const unicos = itens.length;
  if (ids) itens = itens.filter((i) => ids.includes(i.id));
  else if (!todos) itens = selecionarAmostra(itens.filter((i) => !i.invalido));

  for (const item of itens) {
    if (idsAtuais.has(item.id)) item.acao = "ja_existe";
    else if (item.invalido) item.acao = "ignorado";
    else if (documentosAtuais.has(item.novo.documento)) item.acao = "documento_ja_cadastrado";
    else item.acao = "criar";
  }
  const criar = itens.filter((i) => i.acao === "criar");

  console.log(`\nNo legado: ${antigos.size} registros, ${unicos} técnicos distintos | no AESIR: ${atuais.size}`);
  console.log(`Selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("tecnicos", itens.map(({ invalido, ...item }) => item))}`);

  const lotes = [];
  for (let i = 0; i < criar.length; i += 400) {
    const lote = centrais.batch();
    criar.slice(i, i + 400).forEach((item) => lote.create(colecao.doc(item.id), item.novo));
    lotes.push(lote);
  }
  // Os lotes são montados também na simulação, para um dado inválido aparecer antes de gravar.
  if (!gravar) return;
  for (const lote of lotes) await lote.commit();
  console.log(`Técnicos criados: ${criar.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
