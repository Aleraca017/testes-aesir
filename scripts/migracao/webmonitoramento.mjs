// Migra as notícias do monitoramento web:
// passagem-de-plantao / banco webmonitoramento  ->  aesir-odeen / banco webmonitoramento
// (coleções webmonitoramento, webmonitoramento_cargas e webmonitoramento_redesSociais, com os mesmos nomes)
//
// Uso:
//   node scripts/migracao/webmonitoramento.mjs             simulação com amostra de 20 por coleção
//   node scripts/migracao/webmonitoramento.mjs --gravar    grava a amostra
//   --todos        todas as notícias
//
// Mantém o mesmo id (em notícias é o hash da url, usado para não repetir), nunca sobrescreve e marca legado = true.
// Rodar antes: clientes. Pode ser repetida: só entra o que ainda não está no AESIR.
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";

const args = process.argv.slice(2);
const gravar = args.includes("--gravar");
const todos = args.includes("--todos");

const desconhecido = args.find((a) => a !== "--gravar" && a !== "--todos");
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const TAMANHO_AMOSTRA = 20;
const COLECOES = ["webmonitoramento", "webmonitoramento_cargas", "webmonitoramento_redesSociais"];

const contar = (lista) => {
  const m = {};
  for (const v of lista) m[v] = (m[v] || 0) + 1;
  return m;
};
const comoLista = (v) => (Array.isArray(v) ? v : texto(v) ? [texto(v)] : []);
const dia = (v) => v?.toDate?.().toISOString().slice(0, 10) ?? "-";

/** Link de imagem do Instagram traz a validade no parâmetro "oe" (segundos, em hexadecimal). */
function linkVencido(url) {
  try {
    const oe = new URL(url).searchParams.get("oe");
    return Boolean(oe) && Number.parseInt(oe, 16) * 1000 < Date.now();
  } catch {
    return true;
  }
}

/** Post de rede social não tem título nem resumo, e usa nomes de campo que a tela do AESIR não lê. */
function camposDePost(antigo, avisos) {
  const usuario = texto(antigo.usuario).replace(/^@+/, "");
  const rede = /instagram\.com/i.test(antigo.url ?? "") ? "Instagram" : "";
  const legenda = texto(antigo.texto);
  const imagem = texto(antigo.imagem_url);
  if (imagem && linkVencido(imagem)) avisos.push("imagem_com_link_vencido");
  return {
    titulo: `${usuario ? `@${usuario}` : "Publicação"}${rede ? ` no ${rede}` : ""}`,
    resumo: legenda.length > 280 ? `${legenda.slice(0, 277)}...` : legenda,
    ...(rede ? { redeSocial: rede } : {}),
    marcasEncontradas: comoLista(antigo.marcasCitadas),
    "palavras-chave": comoLista(antigo["palavras-chaveCitadas"]),
    ...(texto(antigo.loc_name) ? { location: texto(antigo.loc_name) } : {}),
    ...(imagem && !linkVencido(imagem) ? { imageUrl: imagem } : {}),
  };
}

function converter(doc, clientes) {
  const antigo = doc.data();
  const avisos = [];
  const clienteId = texto(antigo.cliente_id);
  if (!clientes.legado.has(clienteId)) avisos.push("cliente_inexistente");
  else if (!clientes.novos.has(clienteId)) avisos.push("cliente_ainda_nao_migrado");
  if (!antigo.dataPublicacao?.toDate) avisos.push("sem_data_de_publicacao");

  // O AESIR consulta por clienteId; cliente_id continua para quem ainda grava no formato antigo.
  const novo = { ...antigo, clienteId, legado: true };
  for (const campo of ["palavras-chave", "marcasEncontradas"]) {
    if (novo[campo] !== undefined) novo[campo] = comoLista(novo[campo]);
  }
  if (antigo.post_pk !== undefined) Object.assign(novo, camposDePost(antigo, avisos));
  if (antigo.sentimentoHistorico?.length) {
    // O legado guardava a data como texto; o AESIR guarda como Timestamp e marca a notícia como editada.
    novo.sentimentoHistorico = antigo.sentimentoHistorico.map((h) => ({
      ...h,
      alteradoEm: h.alteradoEm?.toDate ? h.alteradoEm : Timestamp.fromDate(new Date(h.alteradoEm)),
    }));
    novo.sentimentoEditado = true;
  }
  return { id: doc.id, novo, avisos };
}

/** Amostra variada: algumas com sentimento editado e depois as mais recentes, um cliente de cada vez. */
function selecionarAmostra(candidatas) {
  const recentes = [...candidatas].sort(
    (a, b) => (b.novo.dataPublicacao?.toMillis() ?? 0) - (a.novo.dataPublicacao?.toMillis() ?? 0)
  );
  const escolhidas = new Set(recentes.filter((i) => i.novo.sentimentoEditado).slice(0, 3));
  const filas = [...Map.groupBy(recentes, (i) => i.novo.clienteId).values()];
  for (let volta = 0; escolhidas.size < TAMANHO_AMOSTRA && filas.some((f) => volta < f.length); volta += 1) {
    for (const fila of filas) {
      if (fila[volta] && escolhidas.size < TAMANHO_AMOSTRA) escolhidas.add(fila[volta]);
    }
  }
  return [...escolhidas];
}

async function main() {
  const { appLegado, appDestino, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  const origem = getFirestore(appLegado, "webmonitoramento");
  const noticias = getFirestore(appDestino, "webmonitoramento");

  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} / webmonitoramento`);
  console.log(`Destino: ${nomeDestino.split(" / ")[0]} / webmonitoramento`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [clientesLegado, clientesNovos] = await Promise.all([
    legadoInterno.collection("clientes").select().get(),
    destino.collection("clientes").select().get(),
  ]);
  const clientes = {
    legado: new Set(clientesLegado.docs.map((d) => d.id)),
    novos: new Set(clientesNovos.docs.map((d) => d.id)),
  };

  const relatorio = [];
  for (const nome of COLECOES) {
    const colecao = noticias.collection(nome);
    const [antigas, atuais] = await Promise.all([
      origem.collection(nome).get(),
      colecao.select("legado").get(),
    ]);
    const existentes = new Set(atuais.docs.map((d) => d.id));
    const convertidas = antigas.docs.map((doc) => converter(doc, clientes));
    // Registros de teste, apontando para cliente que nunca existiu, não vão.
    const validas = convertidas.filter((i) => !i.avisos.includes("cliente_inexistente"));

    let itens = validas;
    if (!todos) {
      // Na segunda execução a amostra já gravada é mantida, em vez de entrarem outras 20.
      const jaGravadas = new Set(atuais.docs.filter((d) => d.data().legado).map((d) => d.id));
      itens = jaGravadas.size
        ? validas.filter((i) => jaGravadas.has(i.id))
        : selecionarAmostra(validas.filter((i) => !existentes.has(i.id)));
    }
    for (const item of itens) item.acao = existentes.has(item.id) ? "ja_existe" : "criar";
    const criar = itens.filter((i) => i.acao === "criar");

    console.log(`\n== ${nome}`);
    console.log(`Lidas no legado: ${antigas.size} | ignoradas (cliente inexistente): ${convertidas.length - validas.length} | selecionadas: ${itens.length}`);
    console.log("Ações      :", contar(itens.map((i) => i.acao)));
    console.log("Clientes   :", new Set(itens.map((i) => i.novo.clienteId)).size);
    console.log("Sentimento :", contar(itens.map((i) => i.novo.sentimento || "(sem)")));
    const datas = itens.map((i) => dia(i.novo.dataPublicacao)).sort();
    console.log("Publicadas :", datas[0], "a", datas.at(-1));
    console.log("Avisos     :", contar(itens.flatMap((i) => i.avisos)));

    if (gravar) {
      for (let i = 0; i < criar.length; i += 200) {
        const lote = noticias.batch();
        for (const item of criar.slice(i, i + 200)) lote.create(colecao.doc(item.id), item.novo);
        await lote.commit();
      }
      console.log(`Criadas ${criar.length}.`);
    }
    relatorio.push(...itens.map((i) => ({ colecao: nome, id: i.id, acao: i.acao, avisos: i.avisos })));
  }

  console.log(`\nRelatório: ${salvar("webmonitoramento", relatorio)}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
