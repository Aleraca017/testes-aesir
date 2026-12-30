// Migra os relatórios de instalação/manutenção:
// passagem-de-plantao / relatorios  ->  aesir-odeen / centrais / relatorios_manutencao
//
// Uso:
//   node scripts/migracao/relatorios.mjs             simulação com amostra de 20
//   node scripts/migracao/relatorios.mjs --gravar    grava a amostra
//   --todos        todos os relatórios
//   --ids=a,b      apenas os ids informados
//   --so-ativos    apenas relatórios de sites ativos
//
// Mantém o mesmo id (os pagamentos apontam para ele), nunca sobrescreve e marca legado = true.
// O preenchimento do legado vira um schemaSnapshot próprio em cada relatório, que a tela do
// AESIR já sabe desenhar, então nenhuma resposta ou foto fica de fora.
import { randomUUID } from "node:crypto";
import { getStorage } from "firebase-admin/storage";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";
import {
  TIPOS_GABINETE_OPCOES,
  TIPOS_REDE_OPCOES,
  TIPOS_SERVICO_RELATORIO_OPCOES,
  SUB_STATUS_RELATORIO_OPCOES,
  DUPLA_VALIDACAO_OPCOES,
  ORIGEM_FINALIZACAO_OPCOES,
} from "../../src/constants/relatorio-campo-schema.js";

const args = process.argv.slice(2);
const gravar = args.includes("--gravar");
const todos = args.includes("--todos");
const soAtivos = args.includes("--so-ativos");
const ids = args.find((a) => a.startsWith("--ids="))?.slice(6).split(",").filter(Boolean);

const TAMANHO_AMOSTRA = 20;

const STATUS = { criado: "Pendente", externopreenchido: "campoPreenchido", concluido: "Concluido" };

// Grafias do legado que não batem com as opções do AESIR só por acento/maiúscula.
const indiceOpcoes = (opcoes, apelidos = {}) =>
  new Map([
    ...opcoes.map((o) => [chaveNome(o), o]),
    ...Object.entries(apelidos).map(([de, para]) => [chaveNome(de), para]),
  ]);

const TIPOS_SERVICO = indiceOpcoes(TIPOS_SERVICO_RELATORIO_OPCOES, {
  "Manutenção corretiva de proteção": "Manutenção Corretiva",
  "Manutenção preventiva de proteção": "Manutenção Preventiva",
  "Instalação de proteção": "Instalação de Proteção",
  "Remoção de proteção": "Remoção de Proteção",
  "Abertura de gabinete": "Abertura de Gabinete",
});
const SUB_STATUS = indiceOpcoes(SUB_STATUS_RELATORIO_OPCOES, {
  "Câmera interna off-line": "Câmera Interna Offline",
  "Câmera externa off-line": "Câmera Externa Offline",
  "Sirene off-line": "Sirene Offline",
  // O AESIR não tem este sub-status; usa a grafia da dupla validação.
  "Sistema off-line": "Sistema Offline",
  "Sistema Offiline": "Sistema Offline",
  "Offiline": "Sistema Offline",
});
const GABINETES = indiceOpcoes(TIPOS_GABINETE_OPCOES);
const REDES = indiceOpcoes(TIPOS_REDE_OPCOES);
const DUPLA_VALIDACAO = indiceOpcoes(DUPLA_VALIDACAO_OPCOES, {
  "Câmera externa off-line": "Câmera Externa Offline",
  "Câmera interna off-line": "Câmera Interna Offline",
  "Sistema off-line": "Sistema Offline",
});
const ORIGENS = indiceOpcoes(ORIGEM_FINALIZACAO_OPCOES, {
  "Problemas de infraestrutura do site": "Problemas de Infraestrutura no Site",
  "Problemas de energia do site": "Problemas de Energia no Site",
});

const CHECKLIST = {
  solenoideSuperior: "Solenóide Superior",
  travaSuperior: "Trava Superior",
  solenoideInferior: "Solenóide Inferior",
  travaInferior: "Trava Inferior",
  fixacaoPoste: "Fixação poste",
  conduiteInferiorPoste: "Conduite inferior do poste",
  cameraInterna: "Câmera interna",
  cameraExterna: "Câmera externa",
  sireneGabinete: "Sirene no interior do gabinete",
  cabosDireitaGabinete: "Cabos passados pela direita do gabinete",
  identificacaoDisjuntor: "Identificação disjuntor",
  identificacaoCabos: "Identificação cabos",
  identificacaoControladora: "Identificação controladora",
  adesivoExterno1: "Adesivo externo 1",
  adesivoExterno2: "Adesivo externo 2",
  geradorNeblina: "Gerador de neblina",
  modem4G: "Modem 4G",
  modemFibra: "Modem fibra",
  cabeamentoInterno: "Cabeamento interno",
};

const EQUIPAMENTOS = {
  cameraInterna: "Câmera interna",
  cameraExterna: "Câmera externa",
  neblina: "Gerador de neblina",
  tagMunin: "Tag Munin",
  modem4G: "Modem 4G",
  conversorFibra: "Conversor de fibra",
  sensorPresenca: "Sensor de presença",
  suportePistao: "Suporte de pistão",
  sireneInterna: "Sirene interna",
  bateriaEstacionaria: "Bateria estacionária",
};

// Texto livre: mantém as quebras de linha.
const livre = (v) => (typeof v === "string" ? v.replace(/\p{Cf}/gu, "").trim() : "");
const simNao = (v) => {
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  const k = chaveNome(v);
  return k === "sim" ? "Sim" : k === "nao" ? "Não" : livre(v);
};
const capitalizar = (v) => {
  const t = texto(v);
  return t ? t[0].toUpperCase() + t.slice(1) : "";
};
const doIndice = (indice, valor, aviso, avisos) => {
  const original = texto(valor);
  if (!original) return "";
  const achado = indice.get(chaveNome(original));
  if (!achado) avisos.push(aviso);
  return achado ?? original;
};
const paraTimestamp = (v) =>
  v?.toDate ? v : Number.isFinite(v?._seconds) ? new Timestamp(v._seconds, v._nanoseconds || 0) : null;
const dataDoDia = (v, aviso, avisos) => {
  const t = texto(v);
  if (!t) return null;
  const data = new Date(`${t}T12:00:00.000-03:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(data.getTime())) {
    avisos.push(aviso);
    return null;
  }
  return Timestamp.fromDate(data);
};

/** Monta uma fase do schemaSnapshot junto com as respostas; só entra o que tem conteúdo. */
function criarFase(id, ordem, titulo, midias) {
  const campos = [];
  const respostas = {};
  const campo = (cid, tipo, label, valor) => {
    campos.push({ id: cid, tipo, label, obrigatorio: false });
    respostas[cid] = valor;
    return valor;
  };
  const midia = (cid, chave, antiga, alvo) => {
    if (antiga?.url) midias.push({ campoId: cid, chave, antiga, alvo });
  };
  return {
    texto(cid, label, valor) {
      const v = livre(valor);
      if (v) campo(cid, "textarea", label, v);
    },
    lista(cid, label, itens) {
      if (itens.length) campo(cid, "checklist_buttons", label, itens);
    },
    foto(cid, label, antiga) {
      if (antiga?.url) midia(cid, "foto", antiga, campo(cid, "photo_only", label, {}));
    },
    fotos(cid, label, lista) {
      const validas = (Array.isArray(lista) ? lista : []).filter((m) => m?.url);
      validas.forEach((m, i) =>
        this.foto(`${cid}_${i + 1}`, validas.length > 1 ? `${label} (${i + 1}/${validas.length})` : label, m)
      );
    },
    condicional(cid, label, possui, antiga) {
      midia(cid, "foto", antiga, campo(cid, "conditional_photo", label, { possui: Boolean(possui) }));
    },
    bateria(cid, label, possui, video) {
      midia(cid, "video", video, campo(cid, "battery_interconnection", label, { possui: Boolean(possui) }));
    },
    fechar: () => (campos.length ? { schema: { id, ordem, titulo, campos }, respostas } : null),
  };
}

function montarPreenchimento(x, d) {
  const p = x.preenchimento ?? {};
  const midias = [];
  const check = p.checklistOperacional ?? {};
  const chegada = p.chegada ?? {};
  const equip = p.equipamentos ?? {};
  const internet = p.internet ?? {};
  const autonomia = p.autonomia;
  const det = autonomia?.detalhes ?? {};
  const fim = p.finalizacao ?? {};

  const f1 = criarFase("legado_checklist", 1, "Fase 1 — Checklist Operacional", midias);
  f1.texto("tipoProtecao", "Tipo de proteção do local", d.tipoProtecao);
  f1.lista("checklistOperacional", "Itens conferidos", Object.keys(CHECKLIST).filter((k) => check[k] === true).map((k) => CHECKLIST[k]));
  f1.texto("minControladoraLigado", "Controladora de energia ligada (min)", check.minControladoraLigado);
  f1.texto("minControladoraDesligado", "Controladora de energia desligada (min)", check.minControladoraDesligado);

  const f2 = criarFase("legado_chegada", 2, "Fase 2 — Chegada ao Site", midias);
  f2.texto("nomeTecnico", "Técnico em campo", chegada.nomeTecnico);
  f2.foto("portao", "Portão do site", chegada.portao);
  const cadeado = chegada.cadeadoPortao;
  if (cadeado) {
    f2.condicional("cadeadoPortao", "Cadeado do portão", cadeado.existe, cadeado.foto);
    f2.texto("cadeadoPortaoTipo", "Tipo de cadeado", capitalizar(cadeado.tipo));
    f2.texto("cadeadoPortaoObs", "Observação do cadeado", cadeado.observacao);
  }
  f2.fotos("gabinetesAntes", "Gabinetes – Antes", chegada.gabinetesAntes);

  const f3 = criarFase("legado_equipamentos", 3, "Fase 3 — Equipamentos", midias);
  for (const [chave, label] of Object.entries(EQUIPAMENTOS)) {
    const item = equip[chave];
    if (item) f3.condicional(chave, label, item.existe, item.foto);
  }
  f3.texto("tagMuninNumero", "Número da Tag Munin", equip.tagMuninNumero ?? equip.tagMunin?.numero);
  f3.foto("travaAtiva", "Trava ativa", equip.travaAtiva);
  f3.fotos("sirene", "Sirene", equip.sirene);

  const f4 = criarFase("legado_autonomia", 4, "Fase 4 — Internet e Autonomia", midias);
  f4.texto("velocidadeAntes", "Velocidade da internet (antes)", internet.velocidadeAntes);
  f4.foto("printAntes", "Print da medição (antes)", internet.printAntes);
  f4.texto("velocidadeDepois", "Velocidade da internet (depois)", internet.velocidadeDepois);
  f4.foto("printDepois", "Print da medição (depois)", internet.printDepois);
  if (autonomia) {
    const video = det.videoTesteUrl ? { url: det.videoTesteUrl } : null;
    f4.bateria("interligacaoBaterias", "Houve interligação das baterias?", autonomia.houveInterligacao, video);
    f4.texto("corteEnergia", "Corte de energia da concessionária", capitalizar(det.corteEnergia));
    f4.texto("funcEletroima", "Eletroímã/pistão e sensores funcionando", simNao(det.funcEletroima));
    f4.texto("camerasOps", "Câmeras operacionais", simNao(det.camerasOps));
    f4.foto("fotoPainelAntes", "Autonomia estimada (antes)", det.fotoPainelAntes);
    f4.foto("fotoPainelDepois", "Autonomia estimada (depois)", det.fotoPainelDepois);
    f4.foto("fotoCabeamento", "Cabeamento instalado", det.fotoCabeamento);
    f4.foto("etiquetaFonte", "Etiqueta I-Systems na fonte", det.etiquetaFonte);
    f4.texto("situacaoFinal", "Situação final", capitalizar(det.situacaoFinal));
  }

  const f5 = criarFase("legado_finalizacao", 5, "Fase 5 — Finalização", midias);
  const imper = fim.impermeabilizacao;
  if (imper) {
    // Duas formas no legado: {existe, foto} e a foto direta.
    if (imper.url) f5.foto("impermeabilizacao", "Impermeabilização dos gabinetes", imper);
    else f5.condicional("impermeabilizacao", "Impermeabilização dos gabinetes", imper.existe, imper.foto);
  }
  f5.foto("fotoInterior", "Interior do site", fim.fotoInterior);
  f5.foto("fotoInteriorSite", "Interior do site", fim.fotoInteriorSite);
  f5.fotos("fotosInteriorSite", "Interior do site", fim.fotosInteriorSite);
  f5.fotos("gabinetesDepois", "Gabinetes – Depois", fim.gabinetesDepois);
  f5.fotos("adesivos", "Adesivos", fim.adesivos);
  f5.fotos("cabosInternos", "Cabos internos", fim.cabosInternos);
  f5.texto("descricaoServico", "Descrição do serviço executado", fim.descricaoServico);

  const fases = [f1, f2, f3, f4, f5].map((f) => f.fechar()).filter(Boolean);
  return { fases, midias };
}

const urlsDe = (v) =>
  typeof v === "string"
    ? /^https?:\/\//.test(v) ? [v] : []
    : v && typeof v === "object" && !v.toDate ? Object.values(v).flatMap(urlsDe) : [];

function acharSite(d, lancamento, ctx) {
  const porLancamento = ctx.sites.get(lancamento?.siteId);
  if (porLancamento) return porLancamento;
  const porMsan = ctx.sitesPorMsan.get(chaveNome(d.codigoMSAN)) ?? [];
  if (porMsan.length === 1) return porMsan[0];
  const endereco = chaveNome(d.enderecoSite);
  const candidatos = porMsan.length ? porMsan : ctx.sitesPorEndereco.get(endereco) ?? [];
  const porEndereco = candidatos.filter((s) => chaveNome(s.endereco) === endereco);
  return porEndereco.length === 1 ? porEndereco[0] : null;
}

function converter(doc, ctx) {
  const x = doc.data();
  const d = x.dadosBasicos ?? {};
  const fin = x.finalizacaoInterna;
  const avisos = [];
  const lancamento = ctx.lancamentoPorRelatorio.get(doc.id);
  const site = acharSite(d, lancamento, ctx);
  if (!site) avisos.push("sem_site");

  const clienteId = texto(site?.clienteId);
  const clienteNome = ctx.clientes.get(clienteId) ?? texto(site?.cliente);

  const status = STATUS[x.status];
  if (!status) avisos.push("status_desconhecido");

  const criadoEm = paraTimestamp(x.createdAt);
  const preenchidoEm = paraTimestamp(x.preenchidoEm);
  const finalizadoEm = paraTimestamp(fin?.finalizadoEm);

  // "Sim - <descrição>" vira Sim + texto de alterações na finalização.
  const alteracaoBruta = texto(d.houveAlteracoes);
  const chaveAlteracao = chaveNome(alteracaoBruta);
  const houveAlteracoes = !chaveAlteracao
    ? ""
    : chaveAlteracao.startsWith("sim")
      ? "Sim"
      : chaveAlteracao === "nao se aplica" ? "Não se aplica" : /^n.{0,2}o$/.test(chaveAlteracao) ? "Não" : alteracaoBruta;
  const alteracoesTexto = houveAlteracoes === "Sim" ? alteracaoBruta.replace(/^sim[\s\-–.:]*/i, "") : "";

  const chegada = x.preenchimento?.chegada ?? {};
  const qtd = Number.parseInt(String(d.qtdMSAN ?? ""), 10);

  const novo = {
    criadoEm,
    atualizadoEm: finalizadoEm ?? preenchidoEm ?? criadoEm,
    criadoPorUid: "",
    criadoPorNome: "",
    clienteId,
    clienteNome,
    status: status ?? "Pendente",
    // O link antigo não vale no AESIR; para um pendente, gere um link novo na tela.
    token: "",
    tokenValido: false,
    dadosBasicos: {
      siteId: site?.id ?? "",
      siteNome: texto(site?.nome),
      codigoMsan: texto(d.codigoMSAN) || texto(site?.msan),
      caUtilizado: texto(d.caUtilizado),
      contemGradil: chaveNome(chegada.contemGradil || d.contemGradil) === "sim",
      dataInicio: dataDoDia(d.dataInicio, "data_inicio_invalida", avisos),
      dataFotos: dataDoDia(d.dataFotos, "data_fotos_invalida", avisos),
      dataFim: dataDoDia(d.dataFim, "data_fim_invalida", avisos),
      detentoraSite: texto(d.detentoraSite) || texto(site?.detentora),
      enderecoSite: texto(d.enderecoSite),
      gradeGpon: chaveNome(chegada.gradeGPON || d.gradeGPON) === "sim",
      "houveAlterações": houveAlteracoes,
      linkMaps: texto(d.linkMaps),
      qtdMsan: qtd >= 0 ? qtd : 0,
      tipoGabinete: doIndice(GABINETES, d.tipoGabinete, "gabinete_sem_equivalente", avisos),
      tipoRede: doIndice(REDES, d.tipoRede, "rede_sem_equivalente", avisos),
      tipoServico: doIndice(TIPOS_SERVICO, d.tipoServico, "tipo_servico_sem_equivalente", avisos),
      subStatus: doIndice(SUB_STATUS, d.substatus, "substatus_sem_equivalente", avisos),
      // O AESIR escolhe o prestador em tecnicos_internos, onde os nomes do legado não existem.
      prestadorId: "",
      prestadorNome: texto(fin?.tecnicoExterno) || texto(d.nomePrestador) || texto(chegada.nomeTecnico),
    },
    legado: true,
  };

  const { fases, midias } = montarPreenchimento(x, d);
  if (fases.length) {
    novo.preenchimentoCampo = {
      fases: Object.fromEntries(fases.map((f) => [f.schema.id, f.respostas])),
      schemaSnapshot: fases.map((f) => f.schema),
      localizacaoCapturada: null,
      preenchidoEm,
    };
  }
  if (urlsDe(x.preenchimento).length !== midias.length) avisos.push("midia_nao_mapeada");

  if (fin) {
    const email = texto(fin.finalizadoPor).toLowerCase();
    const usuario = ctx.usuarioPorEmail.get(email);
    const nota = fin.notaTratativa;
    novo.finalizacaoInterna = {
      origem: doIndice(ORIGENS, fin.origem, "origem_sem_equivalente", avisos),
      duplaValidacao: [
        ...new Set((fin.tarefasExecutadas ?? []).map((t) => doIndice(DUPLA_VALIDACAO, t, "tarefa_sem_equivalente", avisos))),
      ].filter(Boolean),
      houveAlteracoes: houveAlteracoes === "Sim",
      "alterações": alteracoesTexto,
      ...(Number.isFinite(nota) ? { nota } : {}),
      observacoes: livre(fin.observacoesGerais),
      melhorias: livre(fin.sugestaoMelhorias),
      finalizadoEm,
      finalizadoPor: usuario?.nome || email,
      finalizadoPorUid: usuario?.id ?? "",
    };
  } else if (status === "Concluido") {
    avisos.push("concluido_sem_finalizacao");
  }

  // Os pagamentos foram migrados com o mesmo id do lançamento.
  if (lancamento) novo.pagamentoId = lancamento.id;
  else if (fin?.pagamento?.id) avisos.push("pagamento_apagado_no_legado");

  return {
    id: doc.id,
    novo,
    midias,
    avisos,
    siteAtivo: Boolean(site) && site.ativo !== false,
    pendente: !status,
  };
}

/** Variada: primeiro os que já têm pagamento migrado, depois situações e datas diferentes. */
function selecionarAmostra(itens, comPagamento) {
  const tracos = (i) => [
    i.novo.status,
    i.novo.dadosBasicos.tipoServico,
    i.novo.clienteNome,
    i.novo.criadoEm?.toDate().toISOString().slice(0, 7),
    i.siteAtivo ? "ativo" : "inativo",
    ...i.midias.map((m) => m.chave),
    ...i.avisos,
  ];
  const vistos = new Set();
  const escolhidos = [];
  const escolher = (item) => {
    escolhidos.push(item);
    tracos(item).forEach((t) => vistos.add(t));
  };
  itens.filter((i) => comPagamento.has(i.id)).slice(0, 8).forEach(escolher);
  while (escolhidos.length < Math.min(TAMANHO_AMOSTRA, itens.length)) {
    const novos = (i) => (escolhidos.includes(i) ? -1 : new Set(tracos(i).filter((t) => !vistos.has(t))).size);
    let melhor = itens.reduce((a, b) => (novos(b) > novos(a) ? b : a));
    if (novos(melhor) === 0) {
      // Nada de novo: espalha o restante no tempo.
      const resto = itens.filter((i) => !escolhidos.includes(i));
      const passo = Math.max(1, Math.floor(resto.length / (TAMANHO_AMOSTRA - escolhidos.length)));
      melhor = resto[passo - 1];
    }
    escolher(melhor);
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

/** Copia a foto/vídeo para o caminho usado por api/public/telecom/relatorios/preencher. */
async function copiarMidia(item, midia, storageLegado, bucket) {
  const [, origemBucket, caminho] = new URL(midia.antiga.url).pathname.match(/\/b\/([^/]+)\/o\/(.+)$/);
  const arquivo = storageLegado.bucket(origemBucket).file(decodeURIComponent(caminho));
  const [[conteudo], [dados]] = await Promise.all([arquivo.download(), arquivo.getMetadata()]);

  const nome = nomeSeguro(decodeURIComponent(caminho).split("/").pop());
  const momento = item.novo.preenchimentoCampo.preenchidoEm ?? item.novo.criadoEm;
  // Caminho determinístico: rodar de novo sobrescreve o mesmo arquivo em vez de duplicar.
  const storagePath = `relatorios_manutencao/${item.id}/${midia.campoId}_${momento.toMillis()}_${nome}`;
  const token = randomUUID();
  const tipo = dados.contentType || (midia.chave === "video" ? "video/mp4" : "image/jpeg");
  await bucket.file(storagePath).save(conteudo, {
    resumable: false,
    contentType: tipo,
    metadata: {
      contentType: tipo,
      metadata: { firebaseStorageDownloadTokens: token, relatorioId: item.id, campoId: midia.campoId },
    },
  });
  midia.alvo[midia.chave] = {
    nome,
    tipo,
    tamanho: conteudo.length,
    storagePath,
    url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(storagePath)}?alt=media&token=${token}`,
    enviadoEm: momento.toDate().toISOString(),
  };
}

async function copiarMidias(item, storageLegado, bucket) {
  for (const grupo of emGrupos(item.midias, 8)) {
    await Promise.all(
      grupo.map(async (midia) => {
        try {
          await copiarMidia(item, midia, storageLegado, bucket);
        } catch (erro) {
          // Arquivo que já não existe no legado não pode impedir o relatório.
          if (Number(erro.code) === 404) item.avisos.push("midia_inexistente_no_legado");
          else {
            // Outras falhas: o relatório não é criado agora; rodar de novo tenta outra vez.
            item.acao = "falhou_midia";
            item.erro = String(erro.code || erro.message);
          }
        }
      })
    );
  }
}

async function main() {
  const { appLegado, appDestino, legado, legadoInterno, destino, nomeOrigem } = conectar();
  const colecao = getFirestore(appDestino, "centrais").collection("relatorios_manutencao");

  console.log(`Origem : ${nomeOrigem} / relatorios`);
  console.log("Destino: aesir-odeen / centrais / relatorios_manutencao");
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, sites, lancamentos, usuarios, clientesLegado, clientes, pagamentos] = await Promise.all([
    legado.collection("relatorios").get(),
    legado.collection("sites").select("nome", "msan", "endereco", "clienteId", "cliente", "detentora", "ativo").get(),
    legado.collection("lancamentos").select("relatorioId", "siteId").get(),
    legado.collection("usuarios").select("nome", "email").get(),
    legadoInterno.collection("clientes").select("nome").get(),
    destino.collection("clientes").select("nome").get(),
    destino.collection("pagamentos").select("relatorioId").get(),
  ]);

  const listaSites = sites.docs.map((d) => {
    const s = d.data();
    return { ...s, id: d.id, endereco: s.endereco?.extenso ?? s.endereco };
  });
  const agrupar = (chave) =>
    listaSites.reduce((m, s) => {
      const k = chaveNome(s[chave]);
      return k ? m.set(k, [...(m.get(k) ?? []), s]) : m;
    }, new Map());

  const ctx = {
    sites: new Map(listaSites.map((s) => [s.id, s])),
    sitesPorMsan: agrupar("msan"),
    sitesPorEndereco: agrupar("endereco"),
    lancamentoPorRelatorio: new Map(
      lancamentos.docs.filter((d) => d.data().relatorioId).map((d) => [d.data().relatorioId, { ...d.data(), id: d.id }])
    ),
    usuarioPorEmail: new Map(
      usuarios.docs.map((d) => [texto(d.data().email).toLowerCase(), { id: d.id, nome: texto(d.data().nome) }])
    ),
    // O nome do AESIR prevalece; o do legado cobre os clientes ainda não migrados.
    clientes: new Map([...clientesLegado.docs, ...clientes.docs].map((d) => [d.id, texto(d.data().nome)])),
  };
  const comPagamento = new Set(pagamentos.docs.map((d) => d.data().relatorioId).filter(Boolean));

  let itens = antigos.docs.map((doc) => converter(doc, ctx));
  if (soAtivos) itens = itens.filter((i) => i.siteAtivo);
  if (ids) itens = itens.filter((i) => ids.includes(i.id));
  else if (!todos) itens = selecionarAmostra(itens.filter((i) => !i.pendente), comPagamento);

  const jaExistem = new Set();
  for (const grupo of emGrupos(itens, 300)) {
    for (const d of await colecao.firestore.getAll(...grupo.map((i) => colecao.doc(i.id)))) if (d.exists) jaExistem.add(d.id);
  }
  for (const item of itens) {
    item.acao = jaExistem.has(item.id) ? "ja_existe" : item.pendente ? "ignorado" : "criar";
  }

  let criados = 0;
  if (gravar) {
    const storageLegado = getStorage(appLegado);
    const nomeBucket = String(process.env.FIREBASE_STORAGE_BUCKET || "")
      .trim()
      .replace(/^["']|["']$/g, "")
      .replace(/^gs:\/\//i, "")
      .replace(/\/+$/, "");
    const bucket = getStorage(appDestino).bucket(nomeBucket);
    const criar = itens.filter((i) => i.acao === "criar");
    // Um relatório por vez: grava assim que as mídias dele chegam, então dá para interromper e retomar.
    for (const [n, item] of criar.entries()) {
      await copiarMidias(item, storageLegado, bucket);
      if (item.acao !== "criar") continue;
      await colecao.doc(item.id).create(item.novo);
      criados++;
      if ((n + 1) % 10 === 0) console.log(`  ${n + 1}/${criar.length}`);
    }
  }

  console.log(`\nNo legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações       :", contar(itens.map((i) => i.acao)));
  console.log("Status      :", contar(itens.map((i) => i.novo.status)));
  console.log("Tipo serviço:", contar(itens.map((i) => i.novo.dadosBasicos.tipoServico)));
  console.log("Site        :", contar(itens.map((i) => (!i.novo.dadosBasicos.siteId ? "sem site" : i.siteAtivo ? "ativo" : "inativo"))));
  console.log("Avisos      :", contar(itens.flatMap((i) => i.avisos)));
  console.log(`Fotos/vídeos: ${itens.reduce((t, i) => t + i.midias.length, 0)} | vídeos: ${itens.reduce((t, i) => t + i.midias.filter((m) => m.chave === "video").length, 0)}`);
  console.log(`Com pagamento vinculado: ${itens.filter((i) => i.novo.pagamentoId).length} (${itens.filter((i) => comPagamento.has(i.id)).length} já no AESIR)`);
  console.log(`\nRelatório: ${salvar("relatorios", itens.map(({ midias, pendente, ...item }) => ({ ...item, midias: midias.length })))}`);
  if (gravar) console.log(`Relatórios criados: ${criados}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
