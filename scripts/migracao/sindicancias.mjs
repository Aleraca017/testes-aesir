// Migra as sindicâncias:
// passagem-de-plantao / interno / sindicancias  ->  aesir-odeen / interno / sindicancias
//
// Uso:
//   node scripts/migracao/sindicancias.mjs             simulação com amostra de 20
//   node scripts/migracao/sindicancias.mjs --gravar    grava a amostra
//   --todos        todas as sindicâncias
//   --ids=a,b      apenas os ids informados
//
// Mantém o mesmo id (os pagamentos apontam para ele), nunca sobrescreve e marca legado = true.
// Grava direto no Firestore: não chama o SCi2.
// Rodar antes: clientes, usuários e apoios.
import { Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";
import { PRAZO_SINDICANCIA_DO_CLIENTE } from "./lib/prazo-sindicancia.mjs";
import { computeSuspensionBreakdown } from "../../src/lib/sindicancia-tratar.js";

const args = process.argv.slice(2);
const gravar = args.includes("--gravar");
const todos = args.includes("--todos");
const ids = args.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const desconhecido = args.find((a) => a !== "--gravar" && a !== "--todos" && !a.startsWith("--ids="));
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

const TAMANHO_AMOSTRA = 20;
const STATUS = {
  "Análise": "EM ANÁLISE",
  Campo: "CAMPO",
  Finalizado: "FINALIZADO",
  Cancelado: "CANCELADO",
  Suspenso: "SUSPENSO",
};
const TERMINAIS = new Set(["FINALIZADO", "CANCELADO"]);
// Campos do legado sem equivalente no AESIR: ficam guardados à parte, sem aparecer na tela.
const SEM_EQUIVALENTE = [
  "servico", "prazo", "dataRecebimento", "dataEnvioAgente", "diligencia", "entrevista", "interview",
  "relatorio", "aporte", "aporteAutorizado", "aporteValor",
];

const paraData = (v) => {
  const d = v?.toDate ? v.toDate() : v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const ts = (d) => (d ? Timestamp.fromDate(d) : null);
// Número do dia no horário de Brasília.
const diaDe = (d) => Math.floor((d.getTime() - 3 * 3600000) / 86400000);
const meioDia = (iso) => paraData(/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? `${iso}T12:00:00-03:00` : null);
const fimDoDia = (iso) => paraData(/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? `${iso}T23:59:59.999-03:00` : null);
const contar = (lista) => {
  const m = {};
  for (const v of lista) m[v] = (m[v] || 0) + 1;
  return m;
};

/** Mapa "nome normalizado -> id", só para nomes que sempre apontaram para o mesmo id. */
function idPorNome(pares) {
  const vistos = new Map();
  for (const [nome, id] of pares) {
    const chave = chaveNome(nome);
    if (!chave || !id) continue;
    vistos.set(chave, vistos.has(chave) && vistos.get(chave) !== id ? null : id);
  }
  return new Map([...vistos].filter(([, id]) => id));
}

function converter(doc, ctx) {
  const antigo = doc.data();
  const avisos = [];
  const manual = antigo.source !== "sci2";
  const pedido = texto(antigo.pedido);
  // O pedido do SCi2 segue "número_cliente_data_placa_associado".
  const partes = pedido.split("_");

  const numero = Number.parseInt(antigo.numeroSindicancia ?? partes[0], 10);
  if (!Number.isSafeInteger(numero)) avisos.push("sem_numero");
  const placaDoPedido = /^[A-Z]{3}-?\d[A-Z0-9]\d{2}$/i.test(partes[3] ?? "") ? partes[3] : "";
  const placa = texto(antigo.placa || placaDoPedido).toUpperCase().replace(/[^A-Z0-9]/g, "");

  const criadoEm = paraData(antigo.createdAt) ?? paraData(doc.createTime);
  // No cadastro manual o prazo corre a partir do recebimento, que pode ser anterior ao lançamento.
  const recebidoEm = manual ? meioDia(antigo.dataRecebimento) : null;
  const abertura = recebidoEm && diaDe(recebidoEm) !== diaDe(criadoEm) ? recebidoEm : criadoEm;

  const nomeCliente = texto(antigo.clienteNome || antigo.cliente?.nome);
  const clienteDocId =
    texto(antigo.clienteId || antigo.cliente?.id) ||
    ctx.clientePorNome.get(chaveNome(nomeCliente)) ||
    "";
  if (!clienteDocId) avisos.push("cliente_sem_vinculo");
  else if (!ctx.clientesNovos.has(clienteDocId)) avisos.push("cliente_ainda_nao_migrado");
  const sci2CliId = Number.parseInt(ctx.clientesNovos.get(clienteDocId)?.sci2_cliId, 10);

  const nomeResponsavel = texto(antigo.responsavelNome);
  // O nome é o campo que o legado atualizava ao trocar o responsável; o id podia ficar para trás.
  const analistaUid = ctx.analistaPorNome.get(chaveNome(nomeResponsavel)) || texto(antigo.responsavelId);
  const nomeAnalista = texto(ctx.pessoas.get(analistaUid)?.nome) || nomeResponsavel;
  if (!analistaUid) avisos.push("analista_sem_usuario");

  const autor = (v) => {
    const t = texto(v);
    if (/^sci2$/i.test(t)) return "SCi2";
    return ctx.nomePorEmail.get(t.toLowerCase()) || t || "Sistema";
  };

  const agenteId = texto(antigo.agenteId);
  const agente = agenteId
    ? { agenteId, agenteNome: texto(ctx.agentes.get(agenteId)?.nome || antigo.agenteNome) }
    : null;
  if (agente && !ctx.agentes.has(agenteId)) avisos.push("agente_ainda_nao_migrado");

  let corrente = "EM ANÁLISE";
  let antesDaSuspensao = null;
  const historico = [...(antigo.historico ?? [])]
    .map((h) => ({ ...h, quando: paraData(h.data) ?? criadoEm }))
    .sort((a, b) => a.quando - b.quando)
    .map((h) => {
      const entrada = { alteradoPor: autor(h.alteradoPor), data: ts(h.quando) };
      const nota = texto(h.motivo) || texto(h.detalhe);
      if (texto(h.status).startsWith("Atribuição")) {
        return { ...entrada, status: corrente, tipoAlteracao: "edicao_dados", observacao: texto(h.status) };
      }
      let status = STATUS[h.status];
      let observacao = nota;
      if (h.status === "Retomado") {
        status = corrente === "SUSPENSO" ? antesDaSuspensao ?? "EM ANÁLISE" : corrente;
        observacao = "Prazo retomado";
      } else if (!status) {
        avisos.push("status_desconhecido_no_historico");
        status = corrente;
        observacao = texto(h.status);
      }
      if (status === "SUSPENSO" && corrente !== "SUSPENSO") antesDaSuspensao = corrente;
      corrente = status;
      return {
        ...entrada,
        status,
        ...(observacao ? { observacao } : {}),
        ...(h.parecer ? { parecerLabel: texto(h.parecer) } : {}),
      };
    });
  const ultima = (status) => historico.findLast((h) => h.status === status && !h.tipoAlteracao);
  // O agente vai na etapa que mandou para campo, não na retomada de uma suspensão.
  if (agente) {
    const envio = historico.findLast(
      (h) => h.status === "CAMPO" && !h.tipoAlteracao && h.observacao !== "Prazo retomado"
    );
    Object.assign(envio ?? ultima("CAMPO") ?? {}, agente);
  }

  const atual = STATUS[antigo.statusAtual];
  if (!atual) avisos.push("status_desconhecido");
  const status = TERMINAIS.has(atual) ? atual : antigo.isSuspenso ? "SUSPENSO" : atual ?? "EM ANÁLISE";

  const suspensoEm = status === "SUSPENSO" ? paraData(antigo.dataSuspensao) ?? ultima("SUSPENSO")?.data.toDate() : null;
  const suspensao = computeSuspensionBreakdown({
    historico,
    currentStatus: status,
    suspensoEm,
    referenceMs: Date.now(),
  });

  const encerramento = {};
  if (status === "FINALIZADO") {
    const fim = ultima("FINALIZADO")?.data.toDate() ?? criadoEm;
    const limite = fimDoDia(antigo.prazo);
    encerramento.dataFinalizacao = ts(fim);
    if (limite) {
      encerramento.entregueNoPrazo = diaDe(fim) <= diaDe(limite);
      encerramento.dataLimite = ts(limite);
      encerramento.prazoDiasAplicado = Math.max(0, diaDe(limite) - diaDe(abertura) - suspensao.completedDays);
    }
  }
  if (status === "CANCELADO") encerramento.dataCancelamento = ts(ultima("CANCELADO")?.data.toDate() ?? criadoEm);

  const atualizadoEm = historico.reduce((m, h) => (h.data.toDate() > m ? h.data.toDate() : m), criadoEm);
  const tipo = texto(antigo.tipo).toUpperCase().replace("PERÍCIA", "PERICIA");
  const dadosLegado = Object.fromEntries(
    SEM_EQUIVALENTE.filter((c) => antigo[c] !== undefined && antigo[c] !== null && antigo[c] !== "").map((c) => [c, antigo[c]])
  );

  const novo = {
    ...(Number.isSafeInteger(numero) ? { numeroSindicancia: numero } : {}),
    dataSindicancia: ts(abertura),
    criadoEm: ts(criadoEm),
    atualizadoEm: ts(atualizadoEm),
    criadorSindicancia: historico[0]?.alteradoPor ?? "Sistema",
    descricaoSindicancia: pedido,
    nomeCliente,
    ...(clienteDocId ? { clienteDocId } : {}),
    ...(Number.isSafeInteger(sci2CliId) ? { clienteId: sci2CliId } : {}),
    nomeAnalista,
    ...(analistaUid ? { analistaUid } : {}),
    nomeTipoSindicancia: tipo,
    nomeTipoVeiculo: "",
    nomeModalidade: "",
    placa,
    cidade: "",
    estado: "",
    status,
    statusParecer: texto(antigo.parecer),
    statusCampo: "",
    ...(status === "SUSPENSO"
      ? { suspensoEm: ts(suspensoEm), statusAntesSuspensao: atual ?? "EM ANÁLISE" }
      : {}),
    ...(suspensao.completedMs > 0
      ? { diasSuspensos: suspensao.completedDays, tempoSuspensoMs: suspensao.completedMs }
      : {}),
    ...(agente ?? {}),
    ...encerramento,
    pagamentoLiberado: Boolean(antigo.pagamentoLiberado),
    historico,
    ...(Object.keys(dadosLegado).length ? { dadosLegado } : {}),
    legado: true,
  };
  return { id: doc.id, manual, novo, avisos };
}

/** Amostra variada: primeiro as que já têm pagamento migrado, depois um caso de cada tipo, depois datas espalhadas. */
function selecionarAmostra(candidatas, comPagamento) {
  const escolhidas = new Map();
  const somar = (lista, quantas) => {
    for (const item of lista) {
      if (quantas <= 0 || escolhidas.size >= TAMANHO_AMOSTRA) return;
      if (escolhidas.has(item.id)) continue;
      escolhidas.set(item.id, item);
      quantas -= 1;
    }
  };
  const noAesir = (lista) =>
    [...lista].sort((a, b) => Number(a.avisos.length > 0) - Number(b.avisos.length > 0));
  const com = (filtro) => noAesir(candidatas.filter(filtro));

  somar(candidatas.filter((i) => comPagamento.has(i.id)), 8);
  somar(com((i) => i.novo.status === "SUSPENSO"), 1);
  somar(com((i) => i.novo.diasSuspensos > 0), 2);
  somar(com((i) => i.novo.historico.some((h) => h.tipoAlteracao)), 1);
  somar(com((i) => i.novo.status === "CANCELADO"), 2);
  somar(com((i) => i.novo.status === "CAMPO"), 2);
  somar(com((i) => i.novo.status === "EM ANÁLISE" && i.manual), 1);
  somar(com((i) => i.novo.status === "EM ANÁLISE" && !i.manual), 2);
  somar(com((i) => i.novo.statusParecer === "EM CORREÇÃO"), 1);
  somar(com((i) => i.novo.clienteDocId in PRAZO_SINDICANCIA_DO_CLIENTE), 2);
  somar(com((i) => i.novo.dadosLegado?.aporte), 1);
  const resto = noAesir(candidatas.filter((i) => !escolhidas.has(i.id)));
  const passo = Math.max(1, Math.floor(resto.length / TAMANHO_AMOSTRA));
  somar(resto.filter((_, n) => n % passo === 0), TAMANHO_AMOSTRA);
  return [...escolhidas.values()];
}

async function main() {
  const { legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  const colecao = destino.collection("sindicancias");

  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} / interno -> sindicancias`);
  console.log(`Destino: ${nomeDestino} -> sindicancias`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigas, atuais, pessoasLegado, usuarios, clientes, clientesLegado, agentes, apoios, pagamentos] =
    await Promise.all([
      legadoInterno.collection("sindicancias").get(),
      colecao.select("numeroSindicancia", "legado").get(),
      legado.collection("usuarios").get(),
      destino.collection("usuarios").get(),
      destino.collection("clientes").get(),
      legadoInterno.collection("clientes").get(),
      destino.collection("agentes_campo").get(),
      legado.collection("apoios").get(),
      destino.collection("pagamentos").select("sindicanciaId").get(),
    ]);
  const porId = (snap) => new Map(snap.docs.map((d) => [d.id, d.data()]));

  // Cadastro do AESIR prevalece; o do legado cobre quem ainda não foi migrado.
  const pessoas = new Map([...porId(pessoasLegado), ...porId(usuarios)]);
  const registros = antigas.docs.map((d) => d.data());
  const ctx = {
    pessoas,
    nomePorEmail: new Map(
      pessoasLegado.docs
        .filter((d) => d.data().email)
        .map((d) => [d.data().email.toLowerCase(), texto(d.data().nome)])
    ),
    // O SCi2 manda só o nome; o vínculo vem dos registros do próprio legado em que alguém escolheu o cadastro.
    analistaPorNome: idPorNome(registros.map((r) => [r.responsavelNome, r.responsavelId])),
    clientePorNome: new Map([
      ...idPorNome(clientesLegado.docs.map((d) => [d.data().nome, d.id])),
      ...idPorNome(registros.map((r) => [r.clienteNome, r.clienteId])),
    ]),
    clientesNovos: porId(clientes),
    agentes: new Map([...porId(apoios), ...porId(agentes)]),
  };
  // Para o aviso, só vale o agente que já está no AESIR.
  const agentesNovos = new Set(agentes.docs.map((d) => d.id));

  const existentes = new Set(atuais.docs.map((d) => d.id));
  const numerosDoAesir = new Set(
    atuais.docs.filter((d) => !d.data().legado).map((d) => d.data().numeroSindicancia)
  );

  const convertidas = antigas.docs.map((doc) => converter(doc, ctx));
  const numeros = contar(convertidas.map((i) => i.novo.numeroSindicancia));
  for (const item of convertidas) {
    if (item.novo.agenteId && !agentesNovos.has(item.novo.agenteId)) item.avisos.push("agente_ainda_nao_migrado");
    if (numeros[item.novo.numeroSindicancia] > 1) item.avisos.push("numero_repetido_no_legado");
    if (numerosDoAesir.has(item.novo.numeroSindicancia)) item.avisos.push("numero_ja_usado_no_aesir");
    item.avisos = [...new Set(item.avisos)];
  }

  let itens = convertidas;
  if (ids) itens = convertidas.filter((i) => ids.includes(i.id));
  else if (!todos) {
    // Na segunda execução a amostra já gravada é mantida, em vez de entrarem outras 20.
    const jaGravadas = new Set(atuais.docs.filter((d) => d.data().legado).map((d) => d.id));
    itens = jaGravadas.size
      ? convertidas.filter((i) => jaGravadas.has(i.id))
      : selecionarAmostra(
          [...convertidas]
            .filter((i) => !existentes.has(i.id))
            .sort((a, b) => a.novo.dataSindicancia.toMillis() - b.novo.dataSindicancia.toMillis()),
          new Set(pagamentos.docs.map((d) => d.data().sindicanciaId).filter(Boolean))
        );
  }
  for (const item of itens) item.acao = existentes.has(item.id) ? "ja_existe" : "criar";
  const criar = itens.filter((i) => i.acao === "criar");

  console.log(`\nLidas no legado: ${antigas.size} | selecionadas: ${itens.length}`);
  console.log("Ações      :", contar(itens.map((i) => i.acao)));
  console.log("Origem     :", contar(itens.map((i) => (i.manual ? "cadastro manual" : "SCi2"))));
  console.log("Status     :", contar(itens.map((i) => i.novo.status)));
  console.log("Parecer    :", contar(itens.map((i) => i.novo.statusParecer || "(sem)")));
  console.log("Tipo       :", contar(itens.map((i) => i.novo.nomeTipoSindicancia || "(sem)")));
  console.log("Entrega    :", contar(itens.filter((i) => i.novo.status === "FINALIZADO").map((i) => (i.novo.entregueNoPrazo ? "no prazo" : "fora do prazo"))));
  console.log("Cliente    :", itens.filter((i) => i.novo.clienteDocId).length, "com vínculo |", itens.filter((i) => ctx.clientesNovos.has(i.novo.clienteDocId)).length, "já no AESIR");
  console.log("Analista   :", itens.filter((i) => i.novo.analistaUid).length, "com usuário");
  console.log("Agente     :", itens.filter((i) => i.novo.agenteId).length, "com agente");
  console.log("Avisos     :", contar(itens.flatMap((i) => i.avisos)));

  // Regra que no legado estava fixa na tela: esses clientes têm prazo próprio.
  const prazos = Object.entries(PRAZO_SINDICANCIA_DO_CLIENTE).filter(([id]) => {
    const cliente = ctx.clientesNovos.get(id);
    return cliente && !Number.isInteger(cliente.modulosContratados?.sindicancias?.prazo);
  });
  console.log("Prazo próprio a configurar no cliente:", prazos.length);

  if (gravar) {
    let criadas = 0;
    for (let i = 0; i < criar.length; i += 200) {
      const lote = destino.batch();
      for (const item of criar.slice(i, i + 200)) lote.create(colecao.doc(item.id), item.novo);
      await lote.commit();
      criadas += criar.slice(i, i + 200).length;
    }
    for (const [id, dias] of prazos) {
      await destino.collection("clientes").doc(id).update({ "modulosContratados.sindicancias.prazo": dias });
    }
    console.log(`\nCriadas ${criadas}. Clientes com prazo configurado: ${prazos.length}.`);
  }

  console.log(`Relatório: ${salvar("sindicancias", itens)}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
