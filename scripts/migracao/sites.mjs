// Migra sites do inteligencia-odeen (default/sites + subcoleção dispositivos) para o AESIR (interno/sites_odeen).
//
//   node scripts/migracao/sites.mjs            simulação da amostra (20)
//   node scripts/migracao/sites.mjs --gravar   grava a amostra
//   node scripts/migracao/sites.mjs --todos    todos
//   node scripts/migracao/sites.mjs --ids=a,b  apenas os ids informados
//
// Só os sites ativos são migrados. Mantém o mesmo id, porque os acessos de técnicos apontam para ele.
// Os clientes precisam ter sido migrados antes. O que o AESIR não tem campo para guardar fica só no
// relatório. Nunca sobrescreve.

import { GeoPoint } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { texto, UFS } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20;
// Mesmas listas de src/app/api/inteligencia/telecom/controle/sites/odeen/route.js: fora delas o AESIR
// não deixa salvar o site.
const EQUIPAMENTOS = ["OLT", "SITE", "BIOSITE", "BATERIA", "AGREGADOR"];
const PROTECOES = ["CP ZERO VISION", "MONINT", "MONINT II", "OLTP FLASH", "OLTP FULL", "TOWER PROTECTION"];

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => !["--gravar", "--todos"].includes(a) && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const temProtection = (modulos) =>
  Array.isArray(modulos)
    ? modulos.some((m) => texto(m).toLowerCase() === "protection")
    : Object.entries(modulos || {}).some(
        ([chave, v]) => chave.trim().toLowerCase() === "protection" && (v === true || v?.ativo === true)
      );

/** No legado cada equipamento era um documento; no AESIR é um mapa por nome, com quantidade. */
function juntarDispositivos(docs) {
  const porNome = new Map();
  for (const doc of docs) {
    const x = doc.data();
    const nome = texto(x.nome) || texto(x.tipo) || "Dispositivo";
    porNome.set(nome, [...(porNome.get(nome) || []), { ...x, criadoEm: x.criadoEm ?? doc.createTime }]);
  }

  const mapa = {};
  let comInativos = false;
  for (const [nome, itens] of porNome) {
    const ligados = itens.filter((i) => i.status !== false);
    if (ligados.length < itens.length) comInativos = true;
    mapa[nome] = {
      criadoEm: itens.map((i) => i.criadoEm).sort((a, b) => a.toMillis() - b.toMillis())[0],
      ativo: ligados.length > 0,
      tipo: texto(itens[0].tipo),
      quantidade: ligados.length || itens.length,
    };
  }
  return { mapa, comInativos };
}

function converter(doc, dispositivos, clientes) {
  const x = doc.data();
  const avisos = [];

  const cliente = clientes.get(x.clienteId);
  if (!x.clienteId) avisos.push("sem_cliente");
  else if (!cliente) avisos.push("cliente_ainda_nao_migrado");
  else if (!temProtection(cliente.modulosContratados)) avisos.push("cliente_sem_modulo_protection");

  const lat = Number(x.latitude);
  const lng = Number(x.longitude);
  const temCoordenada = Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
  if (!temCoordenada) avisos.push("sem_coordenadas");

  const uf = texto(x.uf).toUpperCase();
  if (uf && !UFS[uf]) avisos.push("uf_invalida");

  const criticidade = Math.max(1, Math.min(10, Math.trunc(Number(x.criticidade)) || 1));
  if (criticidade !== x.criticidade) avisos.push("criticidade_ajustada");

  const equipamentos = [...new Set(texto(x.equipamentoProtegido).split(",").map((e) => e.trim()).filter(Boolean))];
  if (equipamentos.some((e) => !EQUIPAMENTOS.includes(e))) avisos.push("equipamento_fora_da_lista");
  const tipoProtecao = texto(x.tipoProtecao);
  if (tipoProtecao && !PROTECOES.includes(tipoProtecao)) avisos.push("protecao_fora_da_lista");

  const { mapa, comInativos } = juntarDispositivos(dispositivos);
  if (!dispositivos.length) avisos.push("sem_dispositivos");
  if (comInativos) avisos.push("dispositivo_inativo");
  if (x.monitorado === false) avisos.push("ativo_mas_nao_monitorado");
  if (x.anormalidadesAbertas?.length) avisos.push("anormalidade_aberta_nao_migrada");
  if (texto(x.empresa) === "Teste" || texto(x.nome) === "Para Testes") avisos.push("site_de_teste");

  const novo = {
    ativo: true,
    nome: texto(x.nome),
    armario: texto(x.armario),
    msan: texto(x.msan),
    clienteId: cliente ? x.clienteId : "",
    clienteNome: cliente?.nome ?? "",
    criticidade,
    detentora: texto(x.detentora),
    monitoramento: texto(x.empresa),
    tipoProtecao,
    infraestrutura: {
      bateriaEstacionaria: x.bateriaEstacionaria === true,
      fibraOtica: x.fibraOptica === true,
      "4g": x.quatroG === true,
      tagMunin: x.tagMunin === true,
      suportePistaoMenor: x.suportePistaoMenor === true,
    },
    dispositivos: mapa,
    endereco: { extenso: texto(x.endereco), uf, latlong: temCoordenada ? new GeoPoint(lat, lng) : null },
    equipamentosProtegidos: { equipamento: equipamentos.join(", "), equipamentos },
    // O legado guardava em reais; o AESIR guarda em centavos.
    valorEquipamentos: Math.round((Number(x.valorEquipamentos) || 0) * 100),
    sci2: { kit: texto(x.kit), uid: texto(x.uidSci2) },
    criadoEm: x.criadoEm ?? doc.createTime,
    atualizadoEm: x.atualizadoEm ?? x.criadoEm ?? doc.createTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  const semCampoNoAesir = Object.fromEntries(
    ["monitorado", "qtdCameras", "qtdArmarios", "qtdImasPistoes", "qtdEquipamentosProt", "anormalidadesAbertas"]
      .filter((campo) => x[campo] !== undefined)
      .map((campo) => [campo, x[campo]])
  );

  return {
    id: doc.id,
    novo,
    semCampoNoAesir,
    avisos,
    pendente: !novo.nome || avisos.includes("cliente_ainda_nao_migrado"),
  };
}

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

async function main() {
  const { legado, destino, nomeOrigem, nomeDestino } = conectar();
  const colecao = destino.collection("sites_odeen");

  console.log(`Origem : ${nomeOrigem} / sites`);
  console.log(`Destino: ${nomeDestino} / sites_odeen`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, atuais, clientesSnap] = await Promise.all([
    legado.collection("sites").get(),
    colecao.select().get(),
    destino.collection("clientes").get(),
  ]);
  const clientes = new Map(clientesSnap.docs.map((d) => [d.id, d.data()]));
  const idsAtuais = new Set(atuais.docs.map((d) => d.id));

  const ativos = antigos.docs.filter((d) => d.data().ativo === true);
  let itens = await Promise.all(
    ativos.map(async (doc) =>
      converter(doc, (await doc.ref.collection("dispositivos").get()).docs, clientes)
    )
  );
  if (ids) itens = itens.filter((i) => ids.includes(i.id));
  else if (!todos) itens = itens.filter((i) => !i.pendente).slice(0, TAMANHO_AMOSTRA);

  for (const item of itens) {
    item.acao = idsAtuais.has(item.id) ? "ja_existe" : item.pendente ? "ignorado" : "criar";
  }
  const criar = itens.filter((i) => i.acao === "criar");

  console.log(`\nNo legado: ${antigos.size} (${ativos.length} ativos) | no AESIR: ${atuais.size} | selecionados: ${itens.length}`);
  console.log("Ações  :", contar(itens.map((i) => i.acao)));
  console.log("Cliente:", contar(itens.map((i) => i.novo.clienteNome || "(sem)")));
  console.log("Avisos :", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("sites", itens.map(({ pendente, ...item }) => item))}`);

  const lotes = [];
  for (let i = 0; i < criar.length; i += 400) {
    const lote = destino.batch();
    criar.slice(i, i + 400).forEach((item) => lote.create(colecao.doc(item.id), item.novo));
    lotes.push(lote);
  }
  // Os lotes são montados também na simulação, para um dado inválido aparecer antes de gravar.
  if (!gravar) return;
  for (const lote of lotes) await lote.commit();
  console.log(`Sites criados: ${criar.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
