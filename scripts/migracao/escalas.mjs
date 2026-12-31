// Migra as escalas e as trocas de folga:
// passagem-de-plantao / interno / escalas           ->  aesir-odeen / interno / escalas
// passagem-de-plantao / interno / solicitacoes_wfm  ->  aesir-odeen / interno / trocas_wfm
//
// Uso:
//   node scripts/migracao/escalas.mjs             simulação com amostra de 20 escalas
//   node scripts/migracao/escalas.mjs --gravar    grava a amostra
//   --todos        todas as escalas e trocas
//
// Mantém o mesmo id, nunca sobrescreve e marca legado = true.
// Grava direto no Firestore: não chama o Power Automate.
// Rodar antes: usuários (quem ainda não entrou no AESIR aparece como "Usuário não localizado").
import { getAuth } from "firebase-admin/auth";
import { Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { texto } from "./lib/normalizar.mjs";
import { carregarOrganizacao } from "./lib/organizacao.mjs";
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
// Mesmo marco que o legado usa para quem está na escala sem data de vínculo.
const DESDE_SEMPRE = "2000-01-01";
const STATUS_TROCA = {
  PENDENTE_COLEGA: "aguardando solicitado",
  PENDENTE_CONFIRMACAO: "aguardando solicitante",
  PENDENTE_SUPERVISOR: "aguardando supervisor",
  APROVADO: "aprovado",
  RECUSADO: "cancelado",
  CANCELADO: "cancelado",
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const tsDe = (iso) => Timestamp.fromDate(new Date(iso));
// Início à meia-noite de Brasília e fim às 23:59 UTC: o dia é o mesmo no calendário e no formulário do AESIR.
const inicioDoVinculo = (dia) => (DIA.test(dia ?? "") ? tsDe(`${dia}T03:00:00Z`) : null);
const fimDoVinculo = (dia) => (DIA.test(dia ?? "") ? tsDe(`${dia}T23:59:59.999Z`) : null);
// As trocas do AESIR guardam o dia ao meio-dia UTC.
const diaDaTroca = (dia) => (DIA.test(dia ?? "") ? tsDe(`${dia}T12:00:00Z`) : null);
const unicos = (lista) => [...new Set(lista.filter(Boolean))];
const contar = (lista) => {
  const m = {};
  for (const v of lista) m[v] = (m[v] || 0) + 1;
  return m;
};

async function listarContas(app) {
  const contas = [];
  let pagina;
  do {
    const parte = await getAuth(app).listUsers(1000, pagina);
    contas.push(...parte.users);
    pagina = parte.pageToken;
  } while (pagina);
  return contas;
}

function converterEscala(doc, ctx) {
  const antiga = doc.data();
  const avisos = [];
  const tipo = antiga.tipo === "12x36" ? "12x36" : "5x2";

  let vinculosAntigos = antiga.vinculos ?? [];
  if (!vinculosAntigos.length && antiga.usuarios?.length) {
    avisos.push("escala_sem_datas_de_vinculo");
    vinculosAntigos = antiga.usuarios.map((uid) => ({ uid, dataInicioVinculo: DESDE_SEMPRE, dataFimVinculo: null }));
  }

  const citados = unicos([...(antiga.todosUsuarios ?? []), ...(antiga.usuarios ?? []), ...vinculosAntigos.map((v) => v.uid)]);
  if (citados.some((uid) => !ctx.existe(uid))) avisos.push("pessoa_inexistente_removida");

  const vinculos = vinculosAntigos
    .filter((v) => ctx.existe(v.uid))
    .map((v) => ({
      uid: ctx.uidNoAesir(v.uid),
      dataInicioVinculo: inicioDoVinculo(v.dataInicioVinculo || DESDE_SEMPRE),
      dataFimVinculo: fimDoVinculo(v.dataFimVinculo),
    }));

  // No AESIR, "usuarios" são os vínculos não encerrados; no legado o campo ficava parado desde o último salvamento.
  const usuarios = unicos(
    vinculosAntigos
      .filter((v) => ctx.existe(v.uid) && (!v.dataFimVinculo || v.dataFimVinculo >= hoje))
      .map((v) => ctx.uidNoAesir(v.uid))
  );
  const antes = unicos((antiga.usuarios ?? []).filter((uid) => ctx.existe(uid)).map((uid) => ctx.uidNoAesir(uid)));
  if ([...usuarios].sort().join() !== antes.sort().join()) avisos.push("lista_de_ativos_recalculada");

  const diretoria = ctx.org.diretoriaPorNome(antiga.diretoria);
  if (!diretoria) avisos.push("diretoria_sem_par");
  if (antiga.entrada && antiga.entrada === antiga.saida) avisos.push("entrada_igual_a_saida");

  return {
    id: doc.id,
    avisos,
    novo: {
      diretoria: diretoria?.nome ?? texto(antiga.diretoria),
      diretoriaId: diretoria?.id ?? "",
      nome: texto(antiga.nome),
      tipo,
      dataInicio: tipo === "12x36" && DIA.test(antiga.dataInicio ?? "") ? antiga.dataInicio : null,
      diasHomeOffice: tipo === "12x36" ? [] : antiga.diasHomeOffice ?? [],
      entrada: texto(antiga.entrada),
      saida: texto(antiga.saida),
      usuarios,
      vinculos,
      todosUsuarios: unicos([...citados.filter((uid) => ctx.existe(uid)).map((uid) => ctx.uidNoAesir(uid))]),
      criadoEm: antiga.criadoEm ?? Timestamp.now(),
      atualizadoEm: antiga.atualizadoEm ?? antiga.criadoEm ?? Timestamp.now(),
      legado: true,
    },
  };
}

function converterTroca(doc, ctx) {
  const antiga = doc.data();
  const avisos = [];
  const tipo = antiga.tipo === "5x2" ? "5x2" : "12x36";
  const status = STATUS_TROCA[antiga.status];
  if (!status) avisos.push("status_desconhecido");

  // Na 5x2 o par de datas é "dia de home office cancelado" e "novo dia".
  const diaSolicitante = tipo === "5x2" ? antiga.dataHoCancelado : antiga.dataFolgaSolicitante;
  const diaColega = tipo === "5x2" ? antiga.dataHoDesejado : antiga.dataFolgaColega;
  if (!DIA.test(diaSolicitante ?? "")) avisos.push("sem_data");

  const escala = ctx.escalas.get(antiga.escalaId);
  if (!escala) avisos.push("escala_nao_encontrada");
  const diretoriaDaTroca = ctx.org.diretoriaPorNome(antiga.diretoria);
  if (escala && diretoriaDaTroca && diretoriaDaTroca.id !== escala.diretoriaId) avisos.push("diretoria_difere_da_escala");

  const aprovada = status === "aprovado";
  const aprovador = aprovada && antiga.aprovadoPor ? antiga.aprovadoPor : "";
  const recusada = antiga.status === "RECUSADO";

  return {
    id: doc.id,
    avisos,
    novo: {
      tipo,
      status: status ?? "cancelado",
      solicitanteId: ctx.uidNoAesir(antiga.solicitanteId),
      solicitadoId: antiga.colegaId ? ctx.uidNoAesir(antiga.colegaId) : "",
      dataFolgaSolicitante: diaDaTroca(diaSolicitante),
      dataFolgaColega: diaDaTroca(diaColega),
      mesReferencia: DIA.test(diaSolicitante ?? "") ? diaSolicitante.slice(0, 7) : texto(antiga.mesReferencia),
      escalaId: texto(antiga.escalaId),
      diretoriaNome: escala?.diretoria || diretoriaDaTroca?.nome || "",
      diretoriaUid: escala?.diretoriaId || diretoriaDaTroca?.id || "",
      aprovadoEm: aprovada ? antiga.aprovadoEm ?? null : null,
      aprovadoPorUid: aprovador ? ctx.uidNoAesir(aprovador) : "",
      aprovadoPorNome: aprovador ? ctx.nomeDe(aprovador) : "",
      criadoEm: antiga.criadoEm ?? Timestamp.now(),
      atualizadoEm: antiga.atualizadoEm ?? antiga.aprovadoEm ?? antiga.recusadoEm ?? antiga.criadoEm ?? Timestamp.now(),
      legado: true,
      // O AESIR não separa recusa de cancelamento nem guarda o motivo: fica à parte, sem aparecer na tela.
      ...(recusada
        ? {
            dadosLegado: {
              status: antiga.status,
              recusadoPor: antiga.recusadoPor ? ctx.uidNoAesir(antiga.recusadoPor) : "",
              recusadoEm: antiga.recusadoEm ?? null,
              motivoRecusa: texto(antiga.motivoRecusa),
            },
          }
        : {}),
    },
  };
}

async function criarDocumentos(destino, colecao, itens) {
  const criar = itens.filter((i) => i.acao === "criar");
  for (let i = 0; i < criar.length; i += 200) {
    const lote = destino.batch();
    for (const item of criar.slice(i, i + 200)) lote.create(destino.collection(colecao).doc(item.id), item.novo);
    await lote.commit();
  }
  return criar.length;
}

async function main() {
  const { appLegado, appDestino, legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  console.log(`Origem : ${nomeOrigem} (interno)`);
  console.log(`Destino: ${nomeDestino} (interno)`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigas, trocasAntigas, atuais, trocasAtuais, pessoasAntigas, pessoasNovas, contasAntigas, contasNovas, org] =
    await Promise.all([
      legadoInterno.collection("escalas").get(),
      legadoInterno.collection("solicitacoes_wfm").get(),
      destino.collection("escalas").get(),
      destino.collection("trocas_wfm").get(),
      legado.collection("usuarios").get(),
      destino.collection("usuarios").get(),
      listarContas(appLegado),
      listarContas(appDestino),
      carregarOrganizacao(legadoInterno, destino),
    ]);

  // Quem já tinha conta no AESIR com o mesmo e-mail mantém o uid de lá; os demais mantêm o do legado.
  const antigos = new Map(pessoasAntigas.docs.map((d) => [d.id, d.data()]));
  const novos = new Map(pessoasNovas.docs.map((d) => [d.id, d.data()]));
  const emailAntigo = new Map(contasAntigas.map((c) => [c.uid, c.email?.toLowerCase()]));
  const uidPorEmail = new Map(contasNovas.filter((c) => c.email).map((c) => [c.email.toLowerCase(), c.uid]));
  const uidNoAesir = (uid) => (novos.has(uid) ? uid : uidPorEmail.get(emailAntigo.get(uid)) ?? uid);

  const ctx = {
    org,
    uidNoAesir,
    existe: (uid) => antigos.has(uid) || novos.has(uid),
    nomeDe: (uid) => texto(novos.get(uidNoAesir(uid))?.nome) || texto(antigos.get(uid)?.nome),
  };

  const escalas = antigas.docs.map((doc) => converterEscala(doc, ctx));
  ctx.escalas = new Map(escalas.map((i) => [i.id, i.novo]));

  // Uma pessoa só pode estar ativa em uma escala no AESIR.
  const deTeste = new Set(atuais.docs.filter((d) => !d.data().legado).flatMap((d) => d.data().usuarios ?? []));
  const ativos = contar(escalas.flatMap((i) => i.novo.usuarios));
  for (const item of escalas) {
    if (item.novo.usuarios.some((uid) => deTeste.has(uid))) item.avisos.push("pessoa_tambem_em_escala_ja_existente_no_aesir");
    if (item.novo.usuarios.some((uid) => ativos[uid] > 1)) item.avisos.push("pessoa_ativa_em_duas_escalas");
  }

  const existentes = new Set(atuais.docs.map((d) => d.id));
  let selecionadas = escalas;
  if (!todos) {
    const jaGravadas = new Set(atuais.docs.filter((d) => d.data().legado).map((d) => d.id));
    const comTroca = new Set(trocasAntigas.docs.map((d) => d.data().escalaId));
    selecionadas = jaGravadas.size
      ? escalas.filter((i) => jaGravadas.has(i.id))
      : [...escalas]
          .sort((a, b) => Number(comTroca.has(b.id)) - Number(comTroca.has(a.id)) || a.novo.criadoEm.toMillis() - b.novo.criadoEm.toMillis())
          .slice(0, TAMANHO_AMOSTRA);
  }
  for (const item of selecionadas) item.acao = existentes.has(item.id) ? "ja_existe" : "criar";

  const idsSelecionados = new Set(selecionadas.map((i) => i.id));
  const trocasExistentes = new Set(trocasAtuais.docs.map((d) => d.id));
  let trocas = trocasAntigas.docs.map((doc) => converterTroca(doc, ctx));
  if (!todos) {
    trocas = trocas
      .filter((i) => idsSelecionados.has(i.novo.escalaId))
      .sort((a, b) => b.novo.criadoEm.toMillis() - a.novo.criadoEm.toMillis())
      .slice(0, TAMANHO_AMOSTRA);
  }
  for (const item of trocas) {
    item.acao = trocasExistentes.has(item.id)
      ? "ja_existe"
      : item.avisos.includes("status_desconhecido") || item.avisos.includes("sem_data")
        ? "revisar"
        : "criar";
  }

  const pessoas = unicos([
    ...selecionadas.flatMap((i) => i.novo.todosUsuarios),
    ...trocas.flatMap((i) => [i.novo.solicitanteId, i.novo.solicitadoId, i.novo.aprovadoPorUid]),
  ]);
  const semCadastro = pessoas.filter((uid) => !novos.has(uid));

  console.log(`\nEscalas no legado: ${antigas.size} | selecionadas: ${selecionadas.length}`);
  console.log("Ações      :", contar(selecionadas.map((i) => i.acao)));
  console.log("Tipo       :", contar(selecionadas.map((i) => i.novo.tipo)));
  console.log("Diretoria  :", contar(selecionadas.map((i) => i.novo.diretoria)));
  console.log("Avisos     :", contar(selecionadas.flatMap((i) => i.avisos)));
  console.log(`\nTrocas no legado: ${trocasAntigas.size} | selecionadas: ${trocas.length}`);
  console.log("Ações      :", contar(trocas.map((i) => i.acao)));
  console.log("Tipo       :", contar(trocas.map((i) => i.novo.tipo)));
  console.log("Status     :", contar(trocas.map((i) => i.novo.status)));
  console.log("Avisos     :", contar(trocas.flatMap((i) => i.avisos)));
  console.log(`\nPessoas citadas: ${pessoas.length} | ainda sem cadastro no AESIR: ${semCadastro.length}`);

  if (gravar) {
    const nEscalas = await criarDocumentos(destino, "escalas", selecionadas);
    const nTrocas = await criarDocumentos(destino, "trocas_wfm", trocas);
    console.log(`\nCriadas ${nEscalas} escalas e ${nTrocas} trocas.`);
  }

  console.log(`Relatório: ${salvar("escalas", { escalas: selecionadas, trocas, semCadastro })}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
