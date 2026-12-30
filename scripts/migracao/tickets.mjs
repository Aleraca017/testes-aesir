// Migra as solicitações (tickets):
// passagem-de-plantao / interno / solicitacoes  ->  aesir-odeen / interno / tickets (+ subcoleção checkpoints)
//
// Uso:
//   node scripts/migracao/tickets.mjs             simulação com amostra de 20
//   node scripts/migracao/tickets.mjs --gravar    grava a amostra
//   --todos        todos os tickets
//   --ids=a,b      apenas os ids informados
//
// Mantém o mesmo id (os pagamentos apontam para ele), nunca sobrescreve e marca legado = true.
// Grava direto no Firestore: não dispara webhook, Teams nem notificação do sistema.
// Rodar antes: clientes, tipos de solicitação e usuários.
import { createHash, randomUUID } from "node:crypto";
import { getStorage } from "firebase-admin/storage";
import { Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { carregarOrganizacao } from "./lib/organizacao.mjs";
import { salvar } from "./lib/relatorio.mjs";
import { buildAnalistasUpdateFields } from "../../src/lib/ticket-analistas.js";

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
const STATUS_FATURAMENTO = ["ANÁLISE", "CAMPO", "MONITORANDO", "PEND. RELATÓRIO", "PEND. FATURAR", "FINALIZADO"];
const TIPOS_RESPOSTA = { textoCurto: "texto_curto", textoLongo: "texto_longo", data: "data", link: "link" };
const CORES = { "#f59e0b": "amber", "#60a5fa": "blue", "#a78bfa": "purple", "#34d399": "emerald", "#f87171": "red" };
// Nomes que o AESIR já entende sem sub-status.
const STATUS_PADRAO = new Set([
  "pendente", "em tratativa", "em tratativa pelo agente", "concluido",
  "cancelado", "cancelado interno", "cancelado cliente", "suspenso",
]);

// Texto livre: mantém as quebras de linha.
const livre = (v) => (typeof v === "string" ? v.replace(/\p{Cf}/gu, "").trim() : "");
const paraTimestamp = (v) => {
  if (v?.toDate) return v;
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? Timestamp.fromDate(d) : null;
};
const maisRecente = (...datas) => datas.filter(Boolean).sort((a, b) => b.toMillis() - a.toMillis())[0] ?? null;
const listaDe = (v) => (Array.isArray(v) ? v : v && typeof v === "object" ? [v] : []);
const sha6 = (v) => createHash("sha1").update(v).digest("hex").slice(0, 6);
// Mesma limpeza de nome usada no upload de anexos do AESIR.
const nomeSeguro = (nome) =>
  texto(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_") ||
  "anexo";

function categoriaDe(nome) {
  const n = chaveNome(nome);
  if (n === "pendente") return "inicial";
  if (n.includes("cancelad")) return "cancelado";
  if (n.includes("suspens")) return "pausado";
  if (n === "concluido") return "concluido";
  if (/tratativa|andamento|analise/.test(n)) return "andamento";
  return null;
}

/** Tipo do evento de sistema, que define o ícone e a cor na conversa do AESIR. */
function tipoDoEvento(mensagem) {
  if (/^(status alterado|chamado (reaberto|suspenso|cancelado|conclu)|tratativa retomada)/i.test(mensagem)) {
    return "status_alterado";
  }
  if (/^atendentes alterados/i.test(mensagem)) return "analista_alterado";
  return "sistema";
}

/** A conversa do AESIR mostra só o texto do evento; o legado mostrava o autor ao lado, então ele entra na frase. */
function comAutor(mensagem, autor) {
  if (autor === "Sistema") return mensagem;
  if (/cancelado pelo (cliente|operador)/i.test(mensagem)) {
    return mensagem.replace(/(cancelado pelo (?:cliente|operador))/i, `$1 (${autor})`).replace(/\.\s*$/, "");
  }
  const corte = mensagem.search(/\.\s*Motivo:| \(pulando:| — Desfecho:/i);
  if (corte >= 0) return `${mensagem.slice(0, corte)} por ${autor}${mensagem.slice(corte)}`;
  return `${mensagem.replace(/\.\s*$/, "")} por ${autor}`;
}

/** Status de uma etapa do legado no formato do AESIR; etapa própria do tipo vira sub-status. */
function converterEtapa({ nome, id, categoria, cor }, trilha, avisos) {
  const cat = texto(categoria) || categoriaDe(nome);
  if (!cat) avisos.push("status_desconhecido");
  if (cat === "pausado") return { status: "suspenso", substatus: null };
  if (cat === "cancelado") return { status: "cancelado interno", substatus: null };

  const concluido = cat === "concluido";
  if (STATUS_PADRAO.has(chaveNome(nome))) {
    return { status: concluido ? "concluído" : cat === "andamento" ? "em tratativa" : "pendente", substatus: null };
  }

  const etapas = trilha?.ativa ? trilha.etapas : [];
  for (const etapa of etapas) {
    const opcao = etapa.opcoes.find((o) => o.id === id) ?? etapa.opcoes.find((o) => chaveNome(o.nome) === chaveNome(nome));
    if (opcao) {
      return {
        status: opcao.statusMacro,
        substatus: { id: opcao.id, nome: opcao.nome, cor: opcao.cor, etapaId: etapa.id },
      };
    }
  }
  avisos.push("substatus_fora_da_trilha");
  return {
    status: concluido ? "concluído" : "em tratativa",
    substatus: {
      id: null,
      nome: texto(nome),
      cor: CORES[texto(cor).toLowerCase()] ?? (concluido ? "emerald" : "blue"),
      etapaId: null,
    },
  };
}

function textoDoChecklist(x) {
  const blocos = listaDe(x.checklistRespostas);
  if (!blocos.length) return "";
  const por = texto(x.checklistPreenchidoPor?.nome);
  const em = x.checklistPreenchidoEm?.toDate?.().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const linhas = [`CHECKLIST INICIAL (sistema antigo)${por ? ` — ${por}` : ""}${em ? ` em ${em}` : ""}`];
  const porOrdem = (l) => [...(l ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  for (const bloco of porOrdem(blocos)) {
    linhas.push("", `[${texto(bloco.blocoTitulo)}]`);
    for (const p of porOrdem(bloco.perguntas)) {
      const obs = texto(p.observacao);
      linhas.push(`- ${texto(p.titulo)}: ${texto(p.resposta) || "-"}${obs ? ` (${obs})` : ""}`);
    }
  }
  return linhas.join("\n");
}

function converter(doc, ctx) {
  const x = doc.data();
  const avisos = [];
  const arquivos = []; // { antigo, destino(nome) -> caminho, alvo(anexo) }

  const abertura = x.dataSolicitacao;
  if (!abertura) avisos.push("sem_data_de_abertura");

  const clienteId = texto(x.clienteId);
  const cliente = ctx.clientes.get(clienteId);
  const clienteLegado = ctx.clientesLegado.get(clienteId);
  if (!cliente) avisos.push("cliente_ainda_nao_migrado");
  const timeCliente = texto(x.timeCliente) || null;
  if (timeCliente && cliente?.times?.length && !cliente.times.includes(timeCliente)) avisos.push("time_fora_do_cadastro");

  const solicitacaoId = texto(x.tipoSolicitacaoId || x.tipoId);
  const config = ctx.configs.get(solicitacaoId);
  if (!config) avisos.push("tipo_sem_cadastro_no_aesir");
  const noCliente = cliente?.tiposPermitidos?.[solicitacaoId];
  const slaHoras =
    typeof noCliente?.sla === "number" ? noCliente.sla : typeof config?.slaPadrao === "number" ? config.slaPadrao : 24;

  const uenAntiga = texto(x.uen);
  const semUen = !uenAntiga || chaveNome(uenAntiga) === "nao definida";
  const uen = semUen ? undefined : ctx.uenPorNome.get(chaveNome(uenAntiga));
  if (!semUen && !uen) avisos.push("uen_sem_equivalente");

  // Mesma regra de um ticket novo no AESIR: a diretoria é a da UEN (é ela que define quem enxerga na lista).
  // Sem UEN equivalente, vale a diretoria que o legado guardava.
  const diretoria =
    (uen && ctx.org.diretoriaPorId(uen.diretoriaID ?? uen.diretoriaId)) ??
    ctx.org.diretoriaPorNome(x.diretoria || clienteLegado?.diretoria) ??
    ctx.org.diretoriaPorNome(ctx.diretoriaDaUenLegada.get(chaveNome(uenAntiga)));
  if (!diretoria) avisos.push("sem_diretoria");

  const mensagensAntigas = listaDe(x.checkpoints)
    .map((c, indice) => ({ ...c, indice, quando: paraTimestamp(c.dataStr) ?? abertura }))
    .sort((a, b) => a.quando.toMillis() - b.quando.toMillis() || a.indice - b.indice);
  const ultimoLog = (filtro) =>
    mensagensAntigas.filter((c) => c.isSystemLog && !c.isMarco && filtro.test(c.mensagem ?? "")).at(-1);

  // ---- status
  const nomeStatus = texto(x.statusInvestigacao) || "pendente";
  const atual = converterEtapa(
    { nome: nomeStatus, id: x.statusId, categoria: x.statusCategoria, cor: x.statusCor },
    config?.trilhaStatus,
    avisos
  );
  let status = atual.status;
  const logCancelamento = ultimoLog(/cancelado pelo/i);
  if (status === "cancelado interno" && /cancelado pelo cliente/i.test(logCancelamento?.mensagem ?? "")) {
    status = "cancelado cliente";
  }

  let statusAntesSuspensao = null;
  let substatusAntesSuspensao = null;
  if (status === "suspenso") {
    if (x.statusAnteriorPausa) {
      const antes = converterEtapa(x.statusAnteriorPausa, config?.trilhaStatus, avisos);
      statusAntesSuspensao = antes.status;
      substatusAntesSuspensao = antes.substatus ? { ...antes.substatus, statusMacro: antes.status } : null;
    } else {
      statusAntesSuspensao = listaDe(x.tratadoPor).length ? "em tratativa" : "pendente";
    }
  }

  let dataConclusao = null;
  let dataCancelamento = null;
  if (status === "concluído") {
    dataConclusao = x.dataConclusao ?? ultimoLog(/status alterado/i)?.quando ?? x.dataAtualizacao ?? abertura;
    if (!x.dataConclusao) avisos.push("data_de_conclusao_aproximada");
  } else if (status.startsWith("cancelado")) {
    dataCancelamento = logCancelamento?.quando ?? x.dataConclusao ?? x.dataAtualizacao ?? abertura;
  }
  const atualizado = maisRecente(x.dataAtualizacao, dataConclusao, dataCancelamento, mensagensAntigas.at(-1)?.quando, abertura);

  // ---- analistas
  const vistos = new Set();
  const analistas = listaDe(x.tratadoPor)
    .filter((a) => a.uid && !vistos.has(a.uid) && vistos.add(a.uid))
    .map((a, i) => ({
      uid: a.uid,
      nome: texto(a.nome) || texto(ctx.pessoas.get(a.uid)?.nome) || "Analista",
      assumidoEm: i === 0 ? x.dataInicioTratativa?.toDate().toISOString() ?? null : null,
    }));

  // ---- respostas do formulário (o AESIR não tem campo de descrição: vira a primeira resposta)
  const obrigatorias = new Set((config?.perguntas ?? []).filter((p) => p.obrigatorio).map((p) => chaveNome(p.titulo)));
  const respostas = [];
  if (livre(x.descricao)) {
    respostas.push({ titulo: "Descrição do pedido", tipoResposta: "texto_longo", obrigatorio: false, resposta: livre(x.descricao) });
  }
  for (const r of listaDe(x.respostasDinamicas)) {
    respostas.push({
      titulo: texto(r.titulo),
      tipoResposta: TIPOS_RESPOSTA[r.tipoResposta] ?? "texto_curto",
      obrigatorio: obrigatorias.has(chaveNome(r.titulo)),
      resposta: livre(r.resposta),
    });
  }
  if (Number.isFinite(x.coordenadas?.lat) && Number.isFinite(x.coordenadas?.lng)) {
    respostas.push({
      titulo: "Localização no mapa (coordenadas)",
      tipoResposta: "texto_curto",
      obrigatorio: false,
      resposta: `${x.coordenadas.lat}, ${x.coordenadas.lng}`,
    });
  }

  // ---- anexos da abertura
  const anexos = listaDe(x.arquivosEnviados)
    .filter((a) => a?.url)
    .map((a, i) => {
      const nome = texto(a.nome) || `anexo_${i + 1}`;
      const alvo = { nome, tamanho: 0, tipo: texto(a.tipo), storagePath: "", url: a.url };
      arquivos.push({
        alvo,
        url: a.url,
        caminho: `tickets/${clienteId}/${doc.id}/${abertura.toMillis()}_${i + 1}_${nomeSeguro(nome)}`,
      });
      return alvo;
    });

  // ---- mensagens do chat
  const checkpoints = [];
  for (const c of mensagensAntigas) {
    // Lançamentos de pagamento não vão para o chat: o cliente enxerga o chat. Eles já vivem em `pagamentos`.
    if (c.isPagamento) continue;
    const mensagem = livre(c.mensagem);
    const listaAnexos = listaDe(c.anexos).filter((a) => a?.url);
    if (!mensagem && !listaAnexos.length) continue;

    const pessoa = ctx.pessoas.get(c.autorUid);
    const origem = pessoa?.clienteId ? "cliente" : "interno";
    const imagens = [];
    const outros = [];
    let audio = null;
    for (const [i, a] of listaAnexos.entries()) {
      const tipo = texto(a.tipo);
      const nome = texto(a.nome) || `anexo_${i + 1}`;
      const alvo = { nome, tamanho: 0, tipo, storagePath: "", url: a.url };
      let pasta = "arquivos";
      if (tipo.startsWith("image/")) {
        pasta = "imagens";
        imagens.push(alvo);
      } else if (tipo.startsWith("audio/") && !audio) {
        pasta = "audios";
        audio = alvo;
      } else outros.push(alvo);
      arquivos.push({
        alvo,
        url: a.url,
        caminho: `tickets/${doc.id}/chat/${pasta}/${c.quando.toMillis()}_${sha6(a.url)}_${nomeSeguro(nome)}`,
      });
    }

    // Aviso que o legado gerava sozinho (troca de status, atendente etc.): no AESIR é um evento de sistema.
    // O marco também vem com isSystemLog, mas é criado por uma pessoa e continua sendo marco.
    const sistema = Boolean(c.isSystemLog) && !c.isMarco;
    const autorNome = texto(c.autorNome) || texto(pessoa?.nome) || (sistema ? "Sistema" : "Operador");

    checkpoints.push({
      id: `legado_${String(c.indice).padStart(3, "0")}`,
      dados: {
        ...(sistema ? { tipo: "sistema", eventoTipo: tipoDoEvento(mensagem), eventoMeta: null } : {}),
        texto: c.isMarco ? "" : sistema ? comAutor(mensagem, autorNome) : mensagem,
        autorUid: texto(c.autorUid) === "sistema" ? "" : texto(c.autorUid),
        autorNome,
        autorEmail: texto(pessoa?.email),
        autorRole: sistema ? "sistema" : pessoa?.role || (origem === "cliente" ? "cliente" : "operador"),
        autorOrigem: sistema ? "sistema" : origem,
        autorCargo: sistema ? "" : texto(pessoa?.cargo),
        autorTimeCliente: !sistema && origem === "cliente" ? texto(pessoa?.timeCliente) : "",
        imagens,
        arquivos: outros,
        audio,
        replyTo: null,
        marco: c.isMarco ? { titulo: texto(c.mensagem), cor: "blue" } : null,
        criadoEm: c.quando,
      },
    });
  }
  if (checkpoints.length > 490) avisos.push("mensagens_demais_para_um_lote");

  const criador = ctx.pessoas.get(x.usuarioCriador);
  if (!criador) avisos.push("criador_sem_cadastro");
  const cidade = texto(x.cidade);
  const uf = texto(x.estado).toUpperCase();
  const resources = config?.resources ?? {};

  const novo = {
    protocolo: `TK-${abertura.toMillis().toString(36).toUpperCase()}`,
    titulo: texto(x.titulo) || "Solicitação sem título",
    clienteId,
    clienteNome: texto(cliente?.nome) || texto(clienteLegado?.nome),
    clienteCor: cliente?.corSistema || "#3b82f6",
    timeCliente,
    solicitacaoId,
    solicitacaoNome: texto(config?.nome) || texto(x.tipoSolicitacaoNome || x.tipoNome),
    slaHoras,
    // Sempre numérico: sem isso o faturamento do AESIR inventaria o valor a partir do cadastro do cliente.
    valor: Number(x.valorServico) || 0,
    uenId: uen?.id ?? "",
    uenNome: uen?.nome ?? (semUen ? "" : uenAntiga),
    diretoriaId: diretoria?.id ?? "",
    diretoriaNome: diretoria?.nome ?? "",
    status,
    statusTicket: status,
    statusConclusao: texto(x.tipoConclusao) || null,
    ...(atual.substatus
      ? {
          substatusId: atual.substatus.id,
          substatusNome: atual.substatus.nome,
          substatusCor: atual.substatus.cor,
          substatusEtapaId: atual.substatus.etapaId,
        }
      : {}),
    ...(status === "suspenso" ? { statusAntesSuspensao, substatusAntesSuspensao } : {}),
    ...buildAnalistasUpdateFields(analistas),
    dataAbertura: abertura,
    ultimaAtualizacao: atualizado,
    atualizadoEm: atualizado,
    dataConclusao,
    dataCancelamento,
    respostas: respostas.map((r, i) => ({ ordem: i + 1, ...r })),
    anexos,
    estadoCidade: cidade || uf ? { uf, cidade } : null,
    resourcesAtivos: {
      mapaInterativo: Boolean(resources.mapaInterativo),
      yggdrasil: Boolean(resources.yggdrasil),
      checklistInicial: Boolean(resources.checklistInicial),
      estadoCidade: Boolean(resources.estadoCidade),
    },
    criadoPorUid: texto(x.usuarioCriador),
    criadoPorNome: texto(criador?.nome),
    criadoPorEmail: texto(criador?.email),
    criadoEm: abertura,
    legado: true,
  };

  const notas = [livre(x.blocoNotas?.texto), textoDoChecklist(x)].filter(Boolean).join("\n\n");
  if (notas) novo.blocoNotasInterno = notas;
  if (STATUS_FATURAMENTO.includes(x.statusFaturamento)) novo.statusFaturamento = x.statusFaturamento;

  // Só registra a última mensagem quando não é do cliente, para não disparar alerta de "resposta nova".
  // Evento de sistema não é mensagem (o AESIR também não o registra como última).
  const ultima = checkpoints.findLast((c) => c.dados.tipo !== "sistema");
  if (ultima && ultima.dados.autorOrigem !== "cliente") {
    const d = ultima.dados;
    const previa = d.texto || d.marco?.titulo || (d.imagens.length ? "📷 Imagem" : d.audio ? "🎙️ Áudio" : "📎 Arquivo");
    novo.ultimaMensagem = {
      id: ultima.id,
      texto: previa.length > 180 ? `${previa.slice(0, 177)}...` : previa,
      autorUid: d.autorUid,
      autorNome: d.autorNome,
      autorOrigem: d.autorOrigem,
      criadoEm: d.criadoEm,
    };
  }

  return { id: doc.id, novo, checkpoints, arquivos, avisos: [...new Set(avisos)] };
}

/** Variada: primeiro os que já têm pagamento migrado, depois situações e datas diferentes. */
function selecionarAmostra(itens, comPagamento) {
  const tracos = (i) => [
    i.novo.status,
    i.novo.substatusNome,
    i.novo.statusConclusao ? "com desfecho" : "",
    i.novo.solicitacaoNome,
    i.novo.clienteNome,
    i.novo.uenNome,
    i.novo.diretoriaNome,
    i.novo.dataAbertura.toDate().toISOString().slice(0, 7),
    i.novo.blocoNotasInterno ? "com notas" : "",
    i.novo.blocoNotasInterno?.includes("CHECKLIST") ? "com checklist" : "",
    i.novo.statusFaturamento,
    i.novo.estadoCidade ? "com cidade" : "",
    i.novo.respostas.some((r) => r.titulo.startsWith("Localização no mapa")) ? "com coordenadas" : "",
    ...i.checkpoints.flatMap((c) => [c.dados.autorOrigem, c.dados.marco ? "marco" : "", c.dados.audio ? "audio" : "", c.dados.arquivos.length ? "arquivo" : ""]),
    ...i.avisos,
  ].filter(Boolean);
  const vistos = new Set();
  const escolhidos = [];
  const escolher = (item) => {
    escolhidos.push(item);
    tracos(item).forEach((t) => vistos.add(t));
  };
  itens.filter((i) => comPagamento.has(i.id)).slice(0, 6).forEach(escolher);
  while (escolhidos.length < Math.min(TAMANHO_AMOSTRA, itens.length)) {
    const novos = (i) => (escolhidos.includes(i) ? -1 : new Set(tracos(i).filter((t) => !vistos.has(t))).size);
    let melhor = itens.reduce((a, b) => (novos(b) > novos(a) ? b : a));
    if (novos(melhor) === 0) {
      const resto = itens.filter((i) => !escolhidos.includes(i));
      melhor = resto[Math.max(1, Math.floor(resto.length / (TAMANHO_AMOSTRA - escolhidos.length))) - 1];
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

function localizar(storageLegado, url) {
  const [, bucket, caminho] = new URL(url).pathname.match(/\/b\/([^/]+)\/o\/(.+)$/);
  return storageLegado.bucket(bucket).file(decodeURIComponent(caminho));
}

// Arquivo que já não existe no legado mantém o link antigo e não impede o ticket.
async function copiarArquivos(item, storageLegado, bucket) {
  for (const grupo of emGrupos(item.arquivos, 6)) {
    await Promise.all(
      grupo.map(async ({ alvo, url, caminho }) => {
        try {
          const origem = localizar(storageLegado, url);
          const [[conteudo], [dados]] = await Promise.all([origem.download(), origem.getMetadata()]);
          const tipo = dados.contentType || alvo.tipo || "application/octet-stream";
          const token = randomUUID();
          await bucket.file(caminho).save(conteudo, {
            resumable: false,
            contentType: tipo,
            metadata: {
              contentType: tipo,
              metadata: { firebaseStorageDownloadTokens: token, ticketId: item.id, originalName: alvo.nome },
            },
          });
          Object.assign(alvo, {
            tamanho: conteudo.length,
            tipo,
            storagePath: caminho,
            url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}`,
          });
        } catch (erro) {
          if (Number(erro.code) === 404) item.avisos.push("arquivo_inexistente_no_legado");
          else {
            // Outras falhas: o ticket não é criado agora; rodar de novo tenta outra vez.
            item.acao = "falhou_arquivo";
            item.erro = String(erro.code || erro.message);
          }
        }
      })
    );
  }
}

async function medirArquivos(itens, storageLegado) {
  let bytes = 0;
  let inexistentes = 0;
  for (const grupo of emGrupos(itens.flatMap((i) => i.arquivos), 25)) {
    await Promise.all(
      grupo.map(async ({ url }) => {
        try {
          const [dados] = await localizar(storageLegado, url).getMetadata();
          bytes += Number(dados.size) || 0;
        } catch (erro) {
          if (Number(erro.code) !== 404) throw erro;
          inexistentes += 1;
        }
      })
    );
  }
  return { bytes, inexistentes };
}

async function main() {
  const { appLegado, appDestino, legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  const colecao = destino.collection("tickets");

  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} / interno -> solicitacoes`);
  console.log(`Destino: ${nomeDestino} -> tickets`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");

  const [antigos, atuais, pessoasLegado, internos, externos, clientes, clientesLegado, configs, uens, uensLegado, pagamentos, org] =
    await Promise.all([
      legadoInterno.collection("solicitacoes").get(),
      colecao.select().get(),
      legado.collection("usuarios").get(),
      destino.collection("usuarios").get(),
      destino.collection("usuarios_clientes").get(),
      destino.collection("clientes").get(),
      legadoInterno.collection("clientes").get(),
      destino.collection("config_solicitacoes").get(),
      destino.collection("uens").get(),
      legadoInterno.collection("uens").get(),
      destino.collection("pagamentos").select("ticketId").get(),
      carregarOrganizacao(legadoInterno, destino),
    ]);

  // Cadastro do AESIR prevalece; o do legado cobre quem ainda não foi migrado.
  const pessoas = new Map(pessoasLegado.docs.map((d) => [d.id, { ...d.data(), role: undefined }]));
  for (const d of [...internos.docs, ...externos.docs]) {
    const novo = d.data();
    const antigo = pessoas.get(d.id) ?? {};
    pessoas.set(d.id, {
      ...antigo,
      ...novo,
      clienteId: novo.clienteId || antigo.clienteId,
      cargo: novo.cargo || antigo.cargo,
    });
  }
  const porId = (snap) => new Map(snap.docs.map((d) => [d.id, d.data()]));
  const ctx = {
    pessoas,
    clientes: porId(clientes),
    clientesLegado: porId(clientesLegado),
    configs: porId(configs),
    uenPorNome: new Map(uens.docs.map((d) => [chaveNome(d.data().nome), { id: d.id, ...d.data() }])),
    diretoriaDaUenLegada: new Map(uensLegado.docs.map((d) => [chaveNome(d.data().nome), d.data().diretoria])),
    org,
  };
  const existentes = new Set(atuais.docs.map((d) => d.id));
  const comPagamento = new Set(pagamentos.docs.map((d) => d.data().ticketId).filter(Boolean));

  const convertidos = antigos.docs.map((doc) => converter(doc, ctx));
  let itens = convertidos;
  if (ids) itens = convertidos.filter((i) => ids.includes(i.id));
  else if (!todos) {
    const ordenados = convertidos
      .filter((i) => !i.avisos.includes("cliente_ainda_nao_migrado") && !i.avisos.includes("tipo_sem_cadastro_no_aesir"))
      .sort((a, b) => a.novo.dataAbertura.toMillis() - b.novo.dataAbertura.toMillis());
    // Na segunda execução a amostra já gravada é mantida, em vez de entrarem outros 20.
    const jaGravados = (await colecao.where("legado", "==", true).select().get()).docs.map((d) => d.id);
    itens = jaGravados.length
      ? convertidos.filter((i) => jaGravados.includes(i.id))
      : selecionarAmostra(ordenados.filter((i) => !existentes.has(i.id)), comPagamento);
  }
  for (const item of itens) {
    // Sem o cliente ou o tipo no AESIR o ticket ficaria incompleto e não seria refeito depois: espera o cadastro.
    item.acao = existentes.has(item.id)
      ? "ja_existe"
      : item.avisos.includes("cliente_ainda_nao_migrado") || item.avisos.includes("tipo_sem_cadastro_no_aesir")
        ? "aguarda_cadastro"
        : item.avisos.includes("mensagens_demais_para_um_lote") || item.avisos.includes("sem_data_de_abertura")
          ? "ignorado"
          : "criar";
  }
  const criar = itens.filter((i) => i.acao === "criar");

  const protocolos = convertidos.map((i) => i.novo.protocolo);
  if (new Set(protocolos).size !== protocolos.length) throw new Error("Protocolos repetidos entre os tickets convertidos.");

  const storageLegado = getStorage(appLegado);
  const medida = await medirArquivos(criar, storageLegado);

  console.log(`\nLidos no legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações      :", contar(itens.map((i) => i.acao)));
  console.log("Status     :", contar(criar.map((i) => (i.novo.substatusNome ? `${i.novo.status} > ${i.novo.substatusNome}` : i.novo.status))));
  console.log("UEN        :", contar(criar.map((i) => i.novo.uenNome || "(sem)")));
  console.log("Diretoria  :", contar(criar.map((i) => i.novo.diretoriaNome || "(sem)")));
  console.log("Faturamento:", contar(criar.map((i) => i.novo.statusFaturamento || "(padrão da tela)")));
  console.log("Mensagens  :", criar.reduce((s, i) => s + i.checkpoints.length, 0), "| maior conversa:", Math.max(0, ...criar.map((i) => i.checkpoints.length)));
  console.log("Arquivos   :", criar.reduce((s, i) => s + i.arquivos.length, 0), `| ${(medida.bytes / 1048576).toFixed(0)} MB | inexistentes: ${medida.inexistentes}`);
  console.log("Valor total:", criar.reduce((s, i) => s + i.novo.valor, 0).toFixed(2), "| com valor:", criar.filter((i) => i.novo.valor).length);
  console.log("Avisos     :", contar(itens.flatMap((i) => i.avisos)));

  if (gravar) {
    const bucket = getStorage(appDestino).bucket(process.env.FIREBASE_STORAGE_BUCKET.replace(/^["']|["']$/g, ""));
    let criados = 0;
    for (const item of criar) {
      await copiarArquivos(item, storageLegado, bucket);
      if (item.acao !== "criar") continue;
      // Ticket e conversa entram juntos ou não entram.
      const ref = colecao.doc(item.id);
      const lote = destino.batch();
      lote.create(ref, item.novo);
      for (const c of item.checkpoints) lote.create(ref.collection("checkpoints").doc(c.id), c.dados);
      await lote.commit();
      criados += 1;
      if (criados % 25 === 0) console.log(`  ${criados}/${criar.length}`);
    }
    console.log(`\nCriados ${criados}.`, "Falhas:", itens.filter((i) => i.acao === "falhou_arquivo").length);
  }

  console.log(`Relatório: ${salvar("tickets", itens.map(({ arquivos, ...resto }) => resto))}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
