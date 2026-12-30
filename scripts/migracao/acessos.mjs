// Migra acessos de técnicos do inteligencia-odeen (default/movimentacao_tecnicos) para o AESIR
// (centrais/acessos_tecnicos).
//
//   node scripts/migracao/acessos.mjs            simulação da amostra (20)
//   node scripts/migracao/acessos.mjs --gravar   grava a amostra
//   node scripts/migracao/acessos.mjs --todos    todos
//   node scripts/migracao/acessos.mjs --ids=a,b  apenas os ids informados
//
// Só os acessos em sites ativos, como na migração dos sites. Mantém o mesmo id. Rodar depois de sites e
// técnicos: o id de um cadastro repetido de técnico é trocado pelo do que ficou (`legadoIds`).
// Nunca sobrescreve.

import { getFirestore } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20;
// Mesmas listas de src/app/api/inteligencia/telecom/tecnicos/historico/route.js: fora delas o AESIR
// não deixa salvar uma edição do acesso.
const CREDENCIAIS = ["CA", "TTK", "TSK", "NTP", "Lista Vertis"];
const SERVICOS = [
  "Manutenção Corretiva", "Manutenção Preventiva", "Implantação", "Vistoria", "Instalação",
  "Medição", "Limpeza", "Migração", "Remanejamento", "Readequação", "Swap",
];
const SERVICOS_ANTIGOS = { "Medição de Fibra": "Medição", "Instalação de Modem": "Instalação" };

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => !["--gravar", "--todos"].includes(a) && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

function converter(doc, ctx) {
  const x = doc.data();
  const site = ctx.sites.get(x.siteId);
  const avisos = [];

  const idAntigo = texto(x.tecnicoId);
  const tecnicoId = ctx.idAtual.get(idAntigo) ?? idAntigo;
  const tecnico = ctx.tecnicos.get(idAntigo);
  if (!idAntigo) avisos.push("sem_id_de_tecnico");
  else if (!tecnico) avisos.push("tecnico_excluido_no_legado");
  else if (!ctx.tecnicosMigrados.has(tecnicoId)) avisos.push("tecnico_ainda_nao_migrado");
  if (tecnicoId !== idAntigo) avisos.push("tecnico_repetido_religado");

  // No legado a entrada por lista se chamava "Lista IHS" também nos sites da Vertis.
  let tipoCredencial = texto(x.tipoCredencial);
  let codigoCredencial = texto(x.codigoCredencial);
  if (tipoCredencial === "Lista IHS" && chaveNome(site.cliente) === "vertis") {
    tipoCredencial = "Lista Vertis";
    codigoCredencial = "";
    avisos.push("lista_ihs_virou_lista_vertis");
  }
  if (!CREDENCIAIS.includes(tipoCredencial)) avisos.push("credencial_fora_da_lista");

  const servicoAntigo = texto(x.tipoServico);
  const tipoServico = SERVICOS_ANTIGOS[servicoAntigo] ?? servicoAntigo;
  if (!tipoServico) avisos.push("sem_tipo_de_servico");
  else if (!SERVICOS.includes(tipoServico)) avisos.push("tipo_de_servico_fora_da_lista");
  else if (tipoServico !== servicoAntigo) avisos.push("tipo_de_servico_convertido");

  if (!x.dataSaida) avisos.push("sem_saida_registrada");

  const novo = {
    aprovado: x.aprovado === true,
    erro: x.erro === true,
    tipoCredencial,
    codigoCredencial,
    dataEntrada: x.dataEntrada ?? null,
    dataSaida: x.dataSaida ?? null,
    siteId: x.siteId,
    siteNome: texto(x.siteNome),
    siteMsan: texto(x.siteMsan),
    siteEndereco: texto(x.siteEndereco),
    tecnicoId,
    tecnicoNome: texto(x.tecnicoNome),
    tecnicoDocumento: String(tecnico?.documento ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase(),
    empresa: texto(x.empresa),
    tipoServico,
    // O legado não guardava quem registrou.
    registradoPor: "",
    criadoEm: doc.createTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  const pendencias = [
    !x.dataEntrada?.toDate && "sem_data_de_entrada",
    !ctx.sitesMigrados.has(x.siteId) && "site_ainda_nao_migrado",
  ].filter(Boolean);

  return {
    id: doc.id,
    novo,
    original: { tipoCredencial: x.tipoCredencial, tipoServico: x.tipoServico },
    avisos: [...avisos, ...pendencias],
    pendente: pendencias.length > 0,
  };
}

/** Primeiro o que traz uma situação ainda não vista; no empate, o mais recente. */
function selecionarAmostra(itens) {
  const tracos = ({ novo, avisos }) => [
    `credencial:${novo.tipoCredencial}`,
    `servico:${novo.tipoServico}`,
    `site:${novo.siteId}`,
    novo.aprovado ? "aprovado" : "reprovado",
    novo.erro && "erro",
    !avisos.includes("tecnico_ainda_nao_migrado") && avisos.every((a) => !a.includes("tecnico")) && "tecnico_no_aesir",
    ...avisos,
  ].filter(Boolean);

  const resto = [...itens].sort((a, b) => b.novo.dataEntrada.toMillis() - a.novo.dataEntrada.toMillis());
  const escolhidos = [];
  const vistos = new Set();
  while (escolhidos.length < TAMANHO_AMOSTRA && resto.length) {
    const notas = resto.map((i) => tracos(i).filter((t) => !vistos.has(t)).length);
    const [proximo] = resto.splice(notas.indexOf(Math.max(...notas)), 1);
    escolhidos.push(proximo);
    tracos(proximo).forEach((t) => vistos.add(t));
  }
  return escolhidos;
}

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

const emGrupos = (lista, tamanho) =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

async function main() {
  const { legado, destino, appDestino, nomeOrigem, nomeDestino } = conectar();
  const centrais = getFirestore(appDestino, "centrais");
  const colecao = centrais.collection("acessos_tecnicos");

  console.log(`Origem : ${nomeOrigem} / movimentacao_tecnicos`);
  console.log(`Destino: ${nomeDestino.split(" / ")[0]} / centrais / acessos_tecnicos`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [sitesAtivos, sitesNovos, tecnicosNovos] = await Promise.all([
    legado.collection("sites").where("ativo", "==", true).get(),
    destino.collection("sites_odeen").select().get(),
    centrais.collection("tecnicos").select("legadoIds").get(),
  ]);
  const sites = new Map(sitesAtivos.docs.map((d) => [d.id, d.data()]));

  const antigos = [];
  for (const grupo of emGrupos([...sites.keys()], 30)) {
    antigos.push(...(await legado.collection("movimentacao_tecnicos").where("siteId", "in", grupo).get()).docs);
  }

  const idsTecnicos = [...new Set(antigos.map((d) => texto(d.data().tecnicoId)).filter(Boolean))];
  const tecnicos = idsTecnicos.length
    ? await legado.getAll(...idsTecnicos.map((id) => legado.collection("tecnicos_campo").doc(id)))
    : [];

  const ctx = {
    sites,
    sitesMigrados: new Set(sitesNovos.docs.map((d) => d.id)),
    tecnicos: new Map(tecnicos.filter((d) => d.exists).map((d) => [d.id, d.data()])),
    tecnicosMigrados: new Set(tecnicosNovos.docs.map((d) => d.id)),
    idAtual: new Map(tecnicosNovos.docs.flatMap((d) => (d.data().legadoIds || []).map((id) => [id, d.id]))),
  };

  let itens = antigos.map((doc) => converter(doc, ctx));
  if (ids) itens = itens.filter((i) => ids.includes(i.id));
  else if (!todos) itens = selecionarAmostra(itens.filter((i) => !i.pendente));

  const jaExistem = new Set(
    itens.length
      ? (await centrais.getAll(...itens.map((i) => colecao.doc(i.id)))).filter((d) => d.exists).map((d) => d.id)
      : []
  );
  for (const item of itens) {
    item.acao = jaExistem.has(item.id) ? "ja_existe" : item.pendente ? "ignorado" : "criar";
  }
  const criar = itens.filter((i) => i.acao === "criar");

  console.log(`\nAcessos em sites ativos: ${antigos.length} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("acessos", itens.map(({ pendente, ...item }) => item))}`);

  const lotes = emGrupos(criar, 400).map((grupo) => {
    const lote = centrais.batch();
    grupo.forEach((item) => lote.create(colecao.doc(item.id), item.novo));
    return lote;
  });
  // Os lotes são montados também na simulação, para um dado inválido aparecer antes de gravar.
  if (!gravar) return;
  for (const lote of lotes) await lote.commit();
  console.log(`Acessos criados: ${criar.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
