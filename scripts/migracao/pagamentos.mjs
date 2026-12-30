// Migra lançamentos do inteligencia-odeen (default/lancamentos) para o AESIR (interno/pagamentos).
//
//   node scripts/migracao/pagamentos.mjs            simulação da amostra (20)
//   node scripts/migracao/pagamentos.mjs --gravar   grava a amostra e copia as notas fiscais
//   node scripts/migracao/pagamentos.mjs --todos    todos
//   node scripts/migracao/pagamentos.mjs --ids=a,b  apenas os ids informados
//
// Mantém o id do lançamento e os ids das referências (sindicância, ticket, relatório, apoio), mesmo as que
// ainda não foram migradas. O valor continua em reais, como o AESIR grava. Nunca sobrescreve.

import { randomUUID } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { toSafeUenMapKey, validateAvaliacaoRespostas } from "../../src/lib/agente-rating.js";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, normalizarTelefone, texto } from "./lib/normalizar.mjs";
import { carregarOrganizacao } from "./lib/organizacao.mjs";
import { chaveCriterio } from "./lib/rating.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20;
// Tipos de pagamento de ticket do AESIR (src/lib/pagamentos.js). Os do legado sem equivalente ficam com o
// texto original.
const TIPOS_TICKET = {
  "pronta resposta": "prontaResposta",
  preservacao: "preservacao",
  "recuperacao de ativos diversos": "recuperacaoDeAtivos",
  "retirada de equipamento ja negociado": "recuperacaoDeAtivos",
  "investigacao diversa": "investigacao",
  "acompanhamento de investigado": "investigacao",
  "investigacao de sinistro": "investigacao",
  "investigacao deep dives": "investigacao",
  "due diligence": "investigacao",
  "consulta de informacoes pontuais": "investigacao",
};
// Mesma lista de src/lib/faturamento.js.
const STATUS_FATURAMENTO = ["ANÁLISE", "CAMPO", "MONITORANDO", "PEND. RELATÓRIO", "PEND. FATURAR", "FINALIZADO"];
const SEM_CAMPO_NO_AESIR = ["pbSci2", "siteId", "placa", "solicitante", "tipoAcionamento", "aprovadoEm", "aprovadoPorNome"];

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const ids = argumentos.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = argumentos.find((a) => !["--gravar", "--todos"].includes(a) && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const reais = (valor) => Math.round((Number(valor) || 0) * 100) / 100;
const linhas = (valor) => String(valor ?? "").trim();
const DIA_NO_BRASIL = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

/** Investigações antigas guardavam o dia e a hora separados. */
function comHora(ts, hora) {
  if (!ts?.toDate) return null;
  if (!/^\d{2}:\d{2}$/.test(hora ?? "")) return ts;
  return Timestamp.fromDate(new Date(`${DIA_NO_BRASIL.format(ts.toDate())}T${hora}:00-03:00`));
}

/** Refaz a avaliação do legado (notas por critério) no formato p1..p5 do AESIR. */
function converterAvaliacao(avaliacao, configs, uen) {
  const config = configs.get(chaveNome(avaliacao.uenSigla || uen?.nome));
  if (!config) return null;
  const notas = Object.entries(avaliacao.notas || {});
  const respostas = Object.fromEntries(
    config.perguntas.map((p) => [p.id, notas.find(([c]) => chaveCriterio(c) === chaveCriterio(p.rotuloCurto))?.[1]])
  );
  const conferida = validateAvaliacaoRespostas(respostas, config.perguntas);
  return conferida.ok ? conferida : null;
}

function converter(doc, ctx) {
  const x = doc.data();
  const avisos = [];
  const uen = ctx.org.uen(x.uenId);
  const diretoria = uen && ctx.org.diretoriaPorId(uen.diretoriaID ?? uen.diretoriaId);

  const ticketId = texto(x.ticketId);
  const relatorioId = texto(x.relatorioId);
  let sindicanciaId = texto(x.sindicanciaId);
  const placa = texto(x.placa).toUpperCase();
  const numero = texto(x.numeroSindicancia);
  if (!sindicanciaId && !ticketId && !relatorioId && numero) {
    const achadas = (ctx.porNumero.get(numero) ?? []).filter(([, s]) => {
      const outra = texto(s.placa).toUpperCase();
      return !placa || !outra || placa === outra;
    });
    if (achadas.length === 1) {
      sindicanciaId = achadas[0][0];
      avisos.push("sindicancia_achada_pelo_numero");
    }
  }
  if (!ticketId && !relatorioId && !sindicanciaId) avisos.push("sem_vinculo");

  const solicitacao = ctx.solicitacoes.get(ticketId);
  const sindicancia = ctx.sindicancias.get(sindicanciaId);
  const relatorio = ctx.relatorios.get(relatorioId);
  const site = ctx.sites.get(x.siteId);
  const tipoAntigo = texto(x.tipoAcionamento);
  const chaveTipo = chaveNome(tipoAntigo);

  // Sem vínculo, a origem sai da UEN e do tipo de acionamento.
  const origem = relatorioId
    ? "relatorio_manutencao"
    : sindicanciaId
      ? "sindicancia"
      : ticketId
        ? "ticket"
        : uen?.nome === "NS" || chaveTipo.startsWith("sindicancia")
          ? "sindicancia"
          : chaveTipo === "manutencao de equipamentos"
            ? "relatorio_manutencao"
            : "ticket";

  let tipo = origem === "sindicancia" ? "sindicancia" : "manutencaoEquipamentos";
  if (origem === "ticket") {
    tipo = TIPOS_TICKET[chaveTipo] ?? (tipoAntigo || (uen?.nome === "NID" ? "investigacao" : ""));
    if (!Object.values(TIPOS_TICKET).includes(tipo)) avisos.push("tipo_sem_equivalente");
  }

  const porNome = (nome) => ctx.clientePorNome.get(chaveNome(nome));
  const clienteId =
    [
      solicitacao?.clienteId,
      texto(sindicancia?.clienteId),
      sindicancia && porNome(sindicancia.clienteNome || sindicancia.cliente),
      site?.clienteId,
      porNome(x.cliente),
      porNome(x.solicitante),
    ].find((id) => ctx.clientes.has(id)) ?? "";
  if (!clienteId) avisos.push("cliente_sem_cadastro");
  const clienteNome = ctx.clientes.get(clienteId) ?? texto(sindicancia?.clienteNome || x.cliente || x.solicitante);

  // Acionamento pelo SCi2 não aponta para `apoios`: vem com o código e o nome do agente.
  const sci2 = Number(x.sci2AgenteId) || 0;
  let apoioId = texto(x.apoioId);
  let agente = ctx.agentes.get(apoioId);
  const apoioAntigo = ctx.apoios.get(apoioId);
  if (sci2) [apoioId, agente] = ctx.agentesPorSci2.get(sci2) ?? ["", undefined];
  else if (!agente) avisos.push("apoio_ainda_nao_migrado");
  const apoioNome = texto(sci2 ? x.sci2AgenteNome || x.apoioNome : agente?.nome || apoioAntigo?.nome || x.apoioNome);
  if (!apoioNome) avisos.push("sem_apoio");
  const apoioIdSci2 = sci2 || Number(agente?.sci2Id) || 0;

  const inicio = x.dataInicio ?? comHora(x.periodoFrom, x.horaInicio) ?? x.data ?? x.createdAt ?? null;
  const fim = x.dataFim ?? comHora(x.periodoTo, x.horaFim) ?? x.data ?? inicio;
  if (!x.dataInicio) avisos.push("periodo_aproximado");
  else if (fim.toMillis() < inicio.toMillis()) avisos.push("fim_antes_do_inicio");

  const [, horas, minutos] = /^(\d{1,2}):(\d{2})$/.exec(x.horaAdicional ?? "") ?? [];
  const tempoExtra = horas === undefined ? 0 : Number(horas) * 60 + Number(minutos);
  // O AESIR só aceita horas inteiras.
  const horaAdicionalQtd = tempoExtra ? Math.max(1, Math.round(tempoExtra / 60)) : 0;
  if (tempoExtra % 60) avisos.push("hora_adicional_arredondada");
  const kmAdicionalQtd = Math.max(0, Math.round(Number(x.kmAdicional) || 0));
  const valorExtraQtd = Math.max(0, reais(x.valorAdicional));

  const valor = reais(x.valor);
  if (!valor) avisos.push("valor_zerado");

  const lancado = x.lancado === true;
  if (!lancado) avisos.push(x.aprovada === false ? "aguardando_aprovacao" : "nao_lancado");

  const usuario = ctx.usuarios.get(x.criadoPor);
  const criadoPorEmail = texto(x.solicitanteEmail || usuario?.email).toLowerCase();
  const criadoPorNome = texto(usuario?.nome) || ctx.nomePorEmail.get(criadoPorEmail) || criadoPorEmail;
  const criadoPorId = texto(x.criadoPor) || ctx.idPorEmail.get(criadoPorEmail) || "";

  let avaliacaoAgente = null;
  if (x.avaliacaoAgente) {
    const conferida = converterAvaliacao(x.avaliacaoAgente, ctx.configsRating, uen);
    if (conferida) {
      avaliacaoAgente = {
        uenId: uen?.id ?? "",
        uenNome: uen?.nome ?? "",
        uenKey: toSafeUenMapKey(uen?.nome) || "GERAL",
        media: conferida.media,
        estrelas: conferida.estrelas,
        respostas: conferida.respostas,
        perguntas: conferida.detalhes,
        avaliadoEm: x.createdAt,
        avaliadoPorId: criadoPorId,
        avaliadoPorNome: criadoPorNome,
      };
    } else avisos.push("avaliacao_nao_convertida");
  }

  const uenCampos = { uenId: uen?.id ?? "", uenNome: uen?.nome ?? "" };
  const especificos = {
    sindicancia: () => {
      const numeroInteiro = Number.parseInt(sindicancia?.numeroSindicancia ?? numero, 10);
      return {
        sindicanciaId,
        sindicanciaPlaca: texto(sindicancia?.placa).toUpperCase() || placa,
        ...(Number.isSafeInteger(numeroInteiro) ? { sindicanciaNumero: numeroInteiro } : {}),
      };
    },
    ticket: () => ({
      ticketId,
      ticketTipoId: texto(solicitacao?.tipoSolicitacaoId),
      ticketTipoNome: texto(solicitacao?.tipoSolicitacaoNome),
      // O legado não numerava as solicitações.
      ticketProtocolo: "",
    }),
    relatorio_manutencao: () => ({
      relatorioId,
      relatorioSiteId: texto(x.siteId),
      relatorioSiteNome: texto(site?.nome),
      relatorioDataAbertura: relatorio?.createdAt ?? null,
      relatorioDataFinal: relatorio?.finalizacaoInterna?.finalizadoEm ?? null,
      relatorioCriador: "",
    }),
  };

  const novo = {
    origem,
    tipo,
    status: lancado ? "lancado" : "pendente",
    inicio,
    fim,
    apoioId,
    apoioNome,
    apoioGrupo: texto(agente?.nomeGrupo),
    ...(apoioIdSci2 > 0 ? { apoioIdSci2 } : {}),
    apoioTelefone: agente?.telefone || (sci2 ? 0 : normalizarTelefone(apoioAntigo?.telefone).valor),
    valor,
    criadoEm: x.createdAt ?? null,
    criadoPorId,
    criadoPorNome,
    criadoPorEmail,
    horaAdicional: horaAdicionalQtd > 0,
    horaAdicionalQtd,
    kmAdicional: kmAdicionalQtd > 0,
    kmAdicionalQtd,
    valorExtra: valorExtraQtd > 0,
    valorExtraQtd,
    objetivo: linhas(x.objetivo),
    observacao: [x.observacao, x.observacoes].map(linhas).filter(Boolean).join("\n"),
    clienteNome,
    clienteId,
    diretoriaNome: diretoria?.nome ?? "",
    diretoriaId: diretoria?.id ?? "",
    notaFiscalUrl: texto(x.notaFiscalUrl),
    ...(avaliacaoAgente ? { avaliacaoAgente } : {}),
    ...uenCampos,
    ...especificos[origem](),
    ...(lancado
      ? {
          lancadoEm: x.lancadoEm ?? null,
          lancadoPorId: texto(x.lancadoPor?.uid),
          lancadoPor: texto(x.lancadoPor?.nome),
          lancadoPorEmail: texto(x.lancadoPor?.email),
          lancamentoTipo: "soft",
        }
      : {}),
    ...(STATUS_FATURAMENTO.includes(x.statusFaturamento) ? { statusFaturamento: x.statusFaturamento } : {}),
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  const pendencias = [!uen && "uen_desconhecida", !diretoria && "sem_diretoria", !x.createdAt && "sem_data"].filter(Boolean);

  return {
    id: doc.id,
    novo,
    notaAntiga: novo.notaFiscalUrl,
    semCampoNoAesir: Object.fromEntries(
      SEM_CAMPO_NO_AESIR.filter((campo) => x[campo]).map((campo) => [campo, x[campo]])
    ),
    avisos: [...avisos, ...pendencias],
    pendente: pendencias.length > 0,
  };
}

/** Primeiro o que traz uma situação ainda não vista; no empate, o mais recente. */
function selecionarAmostra(itens) {
  const tracos = ({ novo, avisos }) => [
    `uen:${novo.uenNome}`,
    `origem:${novo.origem}`,
    `tipo:${novo.tipo}`,
    `status:${novo.status}`,
    novo.notaFiscalUrl && "com_nota",
    novo.avaliacaoAgente && `avaliacao:${novo.uenNome}`,
    novo.apoioIdSci2 && "apoio_sci2",
    novo.horaAdicional && "hora_adicional",
    novo.kmAdicional && "km_adicional",
    novo.valorExtra && "valor_extra",
    novo.statusFaturamento && "faturamento",
    ...avisos,
  ].filter(Boolean);

  const resto = [...itens].sort((a, b) => b.novo.criadoEm.toMillis() - a.novo.criadoEm.toMillis());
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

const nomeSeguro = (nome) =>
  nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");

/** Copia a nota para o caminho usado por src/app/api/pagamentos/upload-nf/route.js. */
async function copiarNota(item, storageLegado, bucket) {
  const [, origemBucket, caminho] = new URL(item.notaAntiga).pathname.match(/\/b\/([^/]+)\/o\/(.+)$/);
  const arquivo = storageLegado.bucket(origemBucket).file(decodeURIComponent(caminho));
  const [[conteudo], [dados]] = await Promise.all([arquivo.download(), arquivo.getMetadata()]);

  const { origem, sindicanciaId, ticketId, relatorioId } = item.novo;
  const referencia = nomeSeguro(sindicanciaId || ticketId || relatorioId || item.id);
  const nome = nomeSeguro(decodeURIComponent(caminho).split("/").pop());
  item.arquivo = `pagamentos/notas-fiscais/${origem}/${referencia}/${item.id}_${nome}`;

  const token = randomUUID();
  const contentType = dados.contentType || "application/octet-stream";
  await bucket.file(item.arquivo).save(conteudo, {
    resumable: false,
    contentType,
    metadata: {
      contentType,
      metadata: { firebaseStorageDownloadTokens: token, origem, referenciaId: referencia, originalName: nome },
    },
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(item.arquivo)}?alt=media&token=${token}`;
}

async function main() {
  const { appLegado, appDestino, legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  const colecao = destino.collection("pagamentos");

  console.log(`Origem : ${nomeOrigem} / lancamentos`);
  console.log(`Destino: ${nomeDestino} / pagamentos`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, solicitacoes, sindicancias, relatorios, apoios, sites, usuarios, clientes, org, agentes, rating] =
    await Promise.all([
      legado.collection("lancamentos").get(),
      legadoInterno.collection("solicitacoes").select("clienteId", "tipoSolicitacaoId", "tipoSolicitacaoNome").get(),
      legadoInterno.collection("sindicancias").select("clienteId", "clienteNome", "cliente", "placa", "numeroSindicancia").get(),
      legado.collection("relatorios").select("createdAt", "finalizacaoInterna.finalizadoEm").get(),
      legado.collection("apoios").select("nome", "telefone").get(),
      legado.collection("sites").select("nome", "clienteId").get(),
      legado.collection("usuarios").select("nome", "email").get(),
      legadoInterno.collection("clientes").select("nome").get(),
      carregarOrganizacao(legadoInterno, destino),
      destino.collection("agentes_campo").select("nome", "nomeGrupo", "telefone", "sci2Id").get(),
      destino.collection("config_rating_uens").get(),
    ]);

  const mapa = (snap) => new Map(snap.docs.map((d) => [d.id, d.data()]));
  const porEmail = usuarios.docs
    .map((d) => ({ id: d.id, email: texto(d.data().email).toLowerCase(), nome: texto(d.data().nome) }))
    .filter((u) => u.email);
  const porNumero = new Map();
  for (const d of sindicancias.docs) {
    const numero = texto(d.data().numeroSindicancia);
    if (numero) porNumero.set(numero, [...(porNumero.get(numero) ?? []), [d.id, d.data()]]);
  }

  const ctx = {
    org,
    solicitacoes: mapa(solicitacoes),
    sindicancias: mapa(sindicancias),
    porNumero,
    relatorios: mapa(relatorios),
    apoios: mapa(apoios),
    sites: mapa(sites),
    usuarios: mapa(usuarios),
    nomePorEmail: new Map(porEmail.map((u) => [u.email, u.nome])),
    idPorEmail: new Map(porEmail.map((u) => [u.email, u.id])),
    clientes: new Map(clientes.docs.map((d) => [d.id, texto(d.data().nome)])),
    clientePorNome: new Map(clientes.docs.map((d) => [chaveNome(d.data().nome), d.id])),
    agentes: mapa(agentes),
    agentesPorSci2: new Map(
      agentes.docs.filter((d) => Number(d.data().sci2Id) > 0).map((d) => [Number(d.data().sci2Id), [d.id, d.data()]])
    ),
    configsRating: new Map(rating.docs.map((d) => [chaveNome(d.data().uenNome), d.data()])),
  };

  let itens = antigos.docs.map((doc) => converter(doc, ctx));
  if (ids) itens = itens.filter((i) => ids.includes(i.id));
  else if (!todos) itens = selecionarAmostra(itens.filter((i) => !i.pendente));

  const jaExistem = new Set();
  for (const grupo of emGrupos(itens, 400)) {
    for (const d of await destino.getAll(...grupo.map((i) => colecao.doc(i.id)))) if (d.exists) jaExistem.add(d.id);
  }
  for (const item of itens) {
    item.acao = jaExistem.has(item.id) ? "ja_existe" : item.pendente ? "ignorado" : "criar";
  }

  if (gravar) {
    const storageLegado = getStorage(appLegado);
    const nomeBucket = String(process.env.FIREBASE_STORAGE_BUCKET || "")
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/^gs:\/\//i, "")
      .replace(/\/+$/, "");
    const bucket = getStorage(appDestino).bucket(nomeBucket);
    const comNota = itens.filter((i) => i.acao === "criar" && i.notaAntiga);
    for (const grupo of emGrupos(comNota, 8)) {
      await Promise.all(
        grupo.map(async (item) => {
          try {
            item.novo.notaFiscalUrl = await copiarNota(item, storageLegado, bucket);
          } catch (erro) {
            // Sem a nota o pagamento não é criado; rodar de novo tenta outra vez.
            item.acao = "falhou_nota";
            item.erro = String(erro.code || erro.message);
          }
        })
      );
    }
    console.log(`Notas fiscais copiadas: ${comNota.filter((i) => i.acao === "criar").length} de ${comNota.length}`);
  }

  const criar = itens.filter((i) => i.acao === "criar");
  console.log(`\nNo legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  console.log("UEN   :", contar(itens.map((i) => i.novo.uenNome)));
  console.log("Origem:", contar(itens.map((i) => i.novo.origem)));
  console.log("Tipo  :", contar(itens.map((i) => i.novo.tipo)));
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("pagamentos", itens.map(({ pendente, ...item }) => item))}`);

  const lotes = emGrupos(criar, 400).map((grupo) => {
    const lote = destino.batch();
    grupo.forEach((item) => lote.create(colecao.doc(item.id), item.novo));
    return lote;
  });
  // Os lotes são montados também na simulação, para um dado inválido aparecer antes de gravar.
  if (!gravar) return;
  for (const lote of lotes) await lote.commit();
  console.log(`Pagamentos criados: ${criar.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
