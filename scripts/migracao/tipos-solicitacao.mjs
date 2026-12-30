// Migra inteligencia-odeen `interno/tipos_solicitacao` -> AESIR `config_solicitacoes`.
//
//   node scripts/migracao/tipos-solicitacao.mjs            simulação dos tipos usados pelos clientes do AESIR
//   node scripts/migracao/tipos-solicitacao.mjs --gravar   grava esses
//   --todos     leva todos os tipos do legado (carga completa)
//   --ids=a,b   apenas os ids informados
//
// O id do documento é mantido, porque `clientes.tiposPermitidos` aponta para ele. Nada é sobrescrito:
// se o AESIR já tiver um tipo com o mesmo nome, o do AESIR continua valendo.
// O formato de saída segue src/app/api/gerencia/solicitacoes/route.js e src/lib/solicitacao-trilha.js.

import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TIPOS_RESPOSTA = { textoCurto: "texto_curto", textoLongo: "texto_longo", data: "data", link: "link" };
const CRITICIDADES = ["baixa", "media", "alta"]; // prioridade 0, 1 e 2 do legado
const CORES = { "#f59e0b": "amber", "#60a5fa": "blue", "#a78bfa": "purple", "#34d399": "emerald", "#f87171": "red" };
// No AESIR, suspender e cancelar já existem em qualquer trilha.
const CATEGORIAS_DE_EXCECAO = ["pausado", "cancelado"];

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => a !== "--gravar" && a !== "--todos" && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const porOrdem = (lista) => [...(lista || [])].sort((a, b) => (a?.ordem ?? 0) - (b?.ordem ?? 0));

function converterPerguntas(perguntas, avisos) {
  return (perguntas || [])
    .map((p) => {
      if (p.tipoResposta && !TIPOS_RESPOSTA[p.tipoResposta]) avisos.push("tipo_de_resposta_desconhecido");
      return {
        titulo: texto(p.titulo),
        tipoResposta: TIPOS_RESPOSTA[p.tipoResposta] ?? "texto_curto",
        obrigatorio: Boolean(p.obrigatorio),
      };
    })
    .filter((p) => p.titulo);
}

function converterChecklist(checklist) {
  return porOrdem(checklist)
    .map((bloco, b) => ({
      id: texto(bloco.id) || `bloco_${b + 1}`,
      titulo: texto(bloco.titulo),
      criticidade: CRITICIDADES[bloco.prioridade] ?? "baixa",
      perguntas: porOrdem(bloco.perguntas)
        .map((p, i) => ({
          id: texto(p.id) || `perg_${b + 1}_${i + 1}`,
          titulo: texto(p.titulo),
          criticidade: CRITICIDADES[p.prioridade] ?? "baixa",
          obrigatorio: Boolean(p.obrigatorio),
        }))
        .filter((p) => p.titulo)
        .map((p, i) => ({ ...p, ordem: i + 1 })),
    }))
    .filter((bloco) => bloco.titulo || bloco.perguntas.length)
    .map((bloco, i) => ({ ...bloco, titulo: bloco.titulo || `Bloco ${i + 1}`, ordem: i + 1 }));
}

/** O legado guarda uma lista plana com o número da etapa; o AESIR guarda etapas com opções. */
function converterTrilha(antigo, avisos) {
  const desligada = { ativa: false, etapas: [] };
  if (!antigo.personalizarStatus) return desligada;

  const itens = porOrdem(antigo.trilhaStatus);
  const grupos = new Map();
  for (const item of itens) {
    if (CATEGORIAS_DE_EXCECAO.includes(item.categoria) || !(item.etapa > 1)) continue;
    if (!grupos.has(item.etapa)) grupos.set(item.etapa, []);
    grupos.get(item.etapa).push(item);
  }
  if (!grupos.size) {
    avisos.push("trilha_sem_etapas");
    return desligada;
  }

  const inicial = {
    id: "etapa_pendente",
    ordem: 1,
    inicial: true,
    pulavel: false,
    opcoes: [
      {
        id: "pendente",
        nome: "Pendente",
        statusMacro: "pendente",
        cor: CORES[itens.find((i) => i.etapa === 1)?.cor?.toLowerCase()] ?? "amber",
        exigeTipoConclusao: false,
      },
    ],
  };
  const etapas = [...grupos.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, opcoes], i) => ({
      id: `etapa_${i + 2}`,
      ordem: i + 2,
      inicial: false,
      pulavel: opcoes.some((o) => o.pulavel),
      opcoes: opcoes.map((o, j) => {
        const statusMacro = o.categoria === "concluido" ? "concluído" : "em andamento";
        return {
          id: texto(o.id) || `opt_${i + 2}_${j + 1}`,
          nome: texto(o.nome),
          statusMacro,
          cor: CORES[o.cor?.toLowerCase()] ?? (statusMacro === "concluído" ? "emerald" : "blue"),
          exigeTipoConclusao: statusMacro === "concluído",
        };
      }),
    }));

  return { ativa: true, etapas: [inicial, ...etapas] };
}

function converter(doc) {
  const antigo = doc.data();
  const avisos = [];
  const conclusoes = antigo.tiposConclusao || [];

  // Os modelos de relatório não têm campo no AESIR; ficam guardados no relatório da migração.
  const relatorios = conclusoes
    .filter((c) => c?.relatorio)
    .map((c) => ({ conclusao: c.nome, prompt: c.relatorioPrompt }));
  if (relatorios.length) avisos.push("modelo_de_relatorio_sem_campo_no_aesir");

  const resources = {
    mapaInterativo: Boolean(antigo.mapa),
    yggdrasil: Boolean(antigo.yggdrasil),
    checklistInicial: Boolean(antigo.checklistCampo),
    estadoCidade: Boolean(antigo.habilitarLocalizacao),
  };
  // No AESIR, quando o campo de UF/cidade aparece ele é sempre obrigatório.
  if (antigo.habilitarLocalizacao && !antigo.localizacaoObrigatoria) {
    avisos.push("localizacao_opcional_vira_obrigatoria");
  }

  const valorPadrao = Math.max(0, Number(antigo.valorPadrao) || 0);
  if (!Number.isInteger(valorPadrao)) avisos.push("valor_com_centavos");

  const novo = {
    nome: texto(antigo.nome),
    descricao: typeof antigo.descricao === "string" ? antigo.descricao.trim() : "",
    perguntas: converterPerguntas(antigo.perguntas, avisos),
    tiposConclusao: [...new Set(conclusoes.map((c) => texto(typeof c === "string" ? c : c?.nome)).filter(Boolean))],
    tiposConclusaoSubstatus: {},
    resources,
    checklist: resources.checklistInicial ? converterChecklist(antigo.checklist) : [],
    trilhaStatus: converterTrilha(antigo, avisos),
    slaPadrao: Math.max(0, parseInt(antigo.slaPadrao, 10) || 0),
    valorPadrao,
    consideracaoFinanceira: "inicio",
    criadoEm: antigo.criadoEm ?? doc.createTime,
    atualizadoEm: antigo.atualizadoEm ?? doc.updateTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  return { id: doc.id, avisos: [...new Set(avisos)], relatorios, novo };
}

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

async function main() {
  const { legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} / interno -> tipos_solicitacao`);
  console.log(`Destino: ${nomeDestino} -> config_solicitacoes`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, atuais, clientes] = await Promise.all([
    legadoInterno.collection("tipos_solicitacao").get(),
    destino.collection("config_solicitacoes").get(),
    destino.collection("clientes").select("tiposPermitidos").get(),
  ]);

  const usados = new Set(clientes.docs.flatMap((d) => Object.keys(d.data().tiposPermitidos || {})));
  let selecionados = antigos.docs;
  if (ids) selecionados = selecionados.filter((d) => ids.includes(d.id));
  else if (!todos) selecionados = selecionados.filter((d) => usados.has(d.id));

  const existentes = new Set(atuais.docs.map((d) => d.id));
  const nomesNativos = new Set(
    atuais.docs.filter((d) => d.data().legado !== true).map((d) => chaveNome(d.data().nome))
  );
  const itens = selecionados.map((doc) => {
    const item = converter(doc);
    if (existentes.has(item.id)) item.acao = "ja_existe";
    else if (nomesNativos.has(chaveNome(item.novo.nome))) item.acao = "mantido_o_do_aesir";
    else item.acao = item.novo.nome ? "criar" : "ignorado";
    return item;
  });
  const criar = itens.filter((i) => i.acao === "criar");

  console.log(`\nLidos no legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("tipos-solicitacao", itens)}`);

  // O lote é montado também na simulação, para um dado inválido aparecer antes de gravar.
  const lote = destino.batch();
  const colecao = destino.collection("config_solicitacoes");
  for (const item of criar) lote.create(colecao.doc(item.id), item.novo);
  if (!gravar) return;
  await lote.commit();
  console.log(`Criados ${criar.length}.`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
