// Migra furtos do inteligencia-odeen (default/furtos) para o AESIR (centrais/furto_save).
//
//   node scripts/migracao/furtos.mjs            simulação da amostra (20)
//   node scripts/migracao/furtos.mjs --gravar   grava a amostra
//   node scripts/migracao/furtos.mjs --todos    todos
//   node scripts/migracao/furtos.mjs --ids=a,b  apenas os ids informados
//
// Vão todos, inclusive os de sites inativos: o registro guarda o nome e o endereço do site. O valor é o
// saving do legado, sem sinal (no AESIR o `evitado` é que diz se somou ou perdeu), em centavos.
// Mantém o mesmo id. Nunca sobrescreve.

import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20;
// Mesma lista de src/app/api/inteligencia/telecom/controle/furtos/route.js: fora dela o AESIR não deixa
// salvar uma edição do registro.
const TIPOS = ["Furto", "Furto de Fio/Cabos", "Vandalismo", "Recuperação de equipamentos"];
// Os demais tipos do legado não têm equivalente e ficam com o texto original.
const TIPOS_ANTIGOS = {
  "Tentativa de Furto": "Furto",
  "Furto de Equipamentos": "Furto",
  "Furto de Fios/Cabos": "Furto de Fio/Cabos",
  "Tentativa de Vandalismo": "Vandalismo",
};

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => !["--gravar", "--todos"].includes(a) && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const DIA_NO_BRASIL = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });
/** O AESIR guarda só o dia, ao meio-dia UTC. */
const dataDaOcorrencia = (ts) => Timestamp.fromDate(new Date(`${DIA_NO_BRASIL.format(ts.toDate())}T12:00:00.000Z`));

/** Mesma regra da rota do AESIR, que calcula o período a partir do horário. */
function periodoDe(horario) {
  const [, hora] = /^(\d{1,2}):\d{2}$/.exec(horario) || [];
  if (hora === undefined) return "";
  if (hora >= 6 && hora < 12) return "Manhã";
  if (hora >= 12 && hora < 18) return "Tarde";
  if (hora >= 18) return "Noite";
  return "Madrugada";
}

function converter(doc, ctx) {
  const x = doc.data();
  const site = ctx.sites.get(x.siteId);
  const avisos = [];

  const tipoAntigo = texto(x.tipo);
  const tipo = TIPOS_ANTIGOS[tipoAntigo] ?? tipoAntigo;
  if (!TIPOS.includes(tipo)) avisos.push("tipo_sem_equivalente");
  else if (tipo !== tipoAntigo) avisos.push("tipo_convertido");

  const horario = texto(x.horario);
  const periodo = periodoDe(horario) || texto(x.periodo);
  if (periodo !== texto(x.periodo)) avisos.push("periodo_recalculado");

  const valor = Math.round(Math.abs(Number(x.saving) || 0) * 100);
  if (!valor) avisos.push("valor_zerado");

  const email = texto(x.registradoPor).toLowerCase();
  const autor = ctx.nomes.get(email);
  if (email && !autor) avisos.push("registrado_por_sem_cadastro");

  if (site && !ctx.sitesMigrados.has(x.siteId)) avisos.push("site_fora_do_aesir");

  const novo = {
    siteId: texto(x.siteId),
    siteNome: texto(site?.nome),
    siteEndereco: texto(site?.endereco),
    dataOcorrencia: x.dataOcorrencia?.toDate ? dataDaOcorrencia(x.dataOcorrencia) : null,
    evitado: x.evitado === "Sim",
    horario,
    periodo,
    quantidade: String(Math.trunc(Number(x.quantidade) || 0)),
    valor,
    tipo,
    UF: texto(site?.uf || x.uf).toUpperCase(),
    dataRegistro: x.dataRegistro ?? doc.createTime,
    registradoPor: autor || email,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  const pendencias = [
    !novo.dataOcorrencia && "sem_data_de_ocorrencia",
    !site && "site_inexistente",
  ].filter(Boolean);

  // O que o AESIR não tem campo para guardar.
  const semCampoNoAesir = Object.fromEntries(
    ["msan", "cidade", "clienteId", "valorAproximado", "saving"].map((campo) => [campo, x[campo] ?? null])
  );

  return {
    id: doc.id,
    novo,
    original: { tipo: x.tipo, periodo: x.periodo },
    semCampoNoAesir,
    siteAtivo: site?.ativo === true,
    avisos: [...avisos, ...pendencias],
    pendente: pendencias.length > 0,
  };
}

/** Primeiro o que traz uma situação ainda não vista; no empate, o mais recente. */
function selecionarAmostra(itens) {
  const tracos = ({ novo, original, siteAtivo, avisos }) => [
    `tipo:${original.tipo}`,
    `ano:${novo.dataOcorrencia.toDate().getUTCFullYear()}`,
    `uf:${novo.UF}`,
    `quantidade:${Math.min(Number(novo.quantidade), 2)}`,
    novo.evitado ? "evitado" : "nao_evitado",
    siteAtivo ? "site_ativo" : "site_inativo",
    ...avisos,
  ];

  const resto = [...itens].sort((a, b) => b.novo.dataOcorrencia.toMillis() - a.novo.dataOcorrencia.toMillis());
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

async function main() {
  const { legado, destino, appDestino, nomeOrigem, nomeDestino } = conectar();
  const centrais = getFirestore(appDestino, "centrais");
  const colecao = centrais.collection("furto_save");

  console.log(`Origem : ${nomeOrigem} / furtos`);
  console.log(`Destino: ${nomeDestino.split(" / ")[0]} / centrais / furto_save`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, sites, usuarios, sitesNovos] = await Promise.all([
    legado.collection("furtos").get(),
    legado.collection("sites").get(),
    legado.collection("usuarios").get(),
    destino.collection("sites_odeen").select().get(),
  ]);

  const ctx = {
    sites: new Map(sites.docs.map((d) => [d.id, d.data()])),
    sitesMigrados: new Set(sitesNovos.docs.map((d) => d.id)),
    // O legado gravava o e-mail de quem registrou; o AESIR grava o nome.
    nomes: new Map(
      usuarios.docs
        .map((d) => [texto(d.data().email).toLowerCase(), texto(d.data().nome)])
        .filter(([email, nome]) => email && nome)
    ),
  };

  let itens = antigos.docs.map((doc) => converter(doc, ctx));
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

  console.log(`\nNo legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("Tipo  :", contar(itens.map((i) => i.novo.tipo)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("furtos", itens.map(({ pendente, ...item }) => item))}`);

  const lotes = [];
  for (let i = 0; i < criar.length; i += 400) {
    const lote = centrais.batch();
    criar.slice(i, i + 400).forEach((item) => lote.create(colecao.doc(item.id), item.novo));
    lotes.push(lote);
  }
  // Os lotes são montados também na simulação, para um dado inválido aparecer antes de gravar.
  if (!gravar) return;
  for (const lote of lotes) await lote.commit();
  console.log(`Furtos criados: ${criar.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
