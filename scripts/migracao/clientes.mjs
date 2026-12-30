// Migra inteligencia-odeen `interno/clientes` -> AESIR `clientes`.
//
//   node scripts/migracao/clientes.mjs                      simulação (não grava)
//   node scripts/migracao/clientes.mjs --limpar             simulação incluindo a limpeza
//   node scripts/migracao/clientes.mjs --limpar --gravar    faz cópia, apaga os clientes atuais e grava
//   node scripts/migracao/clientes.mjs --restaurar=ARQ --gravar   desfaz uma gravação
//   --todos       leva todos (sem isso, leva uma amostra de 20)
//   --ids=a,b     apenas os ids informados
//
// --limpar apaga só o que foi cadastrado direto no AESIR (sem `legado: true`) e troca, nos registros
// que apontavam para esses clientes, o id antigo pelo do mesmo cliente vindo do legado (PARES).

import { readFileSync } from "node:fs";
import { GeoPoint, Timestamp } from "firebase-admin/firestore";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { salvar } from "./lib/relatorio.mjs";
import { carregarOrganizacao } from "./lib/organizacao.mjs";
import { PRAZO_SINDICANCIA_DO_CLIENTE } from "./lib/prazo-sindicancia.mjs";

const TAMANHO_AMOSTRA = 20;
// Mesmo cliente nos dois sistemas: id atual no AESIR -> id no legado.
const PARES = {
  lSwgShw7sFY3CF6f3y3L: "Z2Bfg10iVyvIhsYAhcCH", // Keeta
  D5UyxxMCqS1aiSS7OKrH: "61fzBr5vqgtaTPuZiYud", // Vertis Towers / VERTIS
  dSkb2NX9LVnBBTjQrctt: "xdcTODTwOcerZ14UMnhH", // Riba Brasil
};
const REFERENCIAS = [
  ["pagamentos", "clienteId"],
  ["sindicancias", "clienteDocId"],
  ["sites_odeen", "clienteId"],
  ["tickets", "clienteId"],
  ["usuarios_clientes", "clienteId"],
];
const MODULOS = [
  "monitoramentoWebRedesSociais",
  "monitoramentoWebSentimento",
  "monitoramentoWebCargas",
  "monitoramentoWebMarketplace",
  "protection",
  "tickets",
  "sindicancias",
];
const MODULOS_SO_DO_AESIR = ["tickets", "sindicancias"];
const NOMES_DE_TESTE = /exemplo|obsolet/i;

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const limpar = argumentos.includes("--limpar");
const todos = argumentos.includes("--todos");
const valorDe = (opcao) => argumentos.find((a) => a.startsWith(opcao))?.slice(opcao.length);
const ids = valorDe("--ids=")?.split(",").filter(Boolean);
const arquivoRestaurar = valorDe("--restaurar=");

const desconhecido = argumentos.find(
  (a) => !["--gravar", "--limpar", "--todos"].includes(a) && !/^--(ids|restaurar)=/.test(a)
);
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

// ---------- conversão ----------

function lista(valor, ajustar, maximo = 100) {
  const vistos = new Map();
  for (const item of Array.isArray(valor) ? valor : []) {
    const limpo = typeof item === "string" ? ajustar(item) : "";
    if (limpo && !vistos.has(limpo.toLocaleLowerCase("pt-BR"))) {
      vistos.set(limpo.toLocaleLowerCase("pt-BR"), limpo);
    }
  }
  return [...vistos.values()].slice(0, maximo);
}

// Mesmas regras de src/app/api/webmonitoramento/configuracao/route.js
const palavra = (s) => s.replace(/\s+/g, "").toLocaleLowerCase("pt-BR").slice(0, 100);
const hashtag = (s) => {
  const corpo = s.trim().replace(/^#+/, "").replace(/\s+/g, "").slice(0, 100);
  return corpo ? `#${corpo}` : "";
};
const perfil = (s) => s.trim().replace(/^@+/, "").replace(/\s+/g, "").slice(0, 100);
const cidade = (s) => s.trim().slice(0, 160);

function consultas(valor) {
  const itens = (Array.isArray(valor) ? valor : [])
    .map((q) => ({
      // Na tela de cargas do legado a classificação se chamava `segmento`.
      classificacao: texto(q?.classificacao ?? q?.segmento).slice(0, 120),
      expressao: typeof q?.expressao === "string" ? q.expressao.trim().slice(0, 500) : "",
    }))
    .filter((q) => q.classificacao && q.expressao);
  return [...new Map(itens.map((q) => [chaveNome(`${q.classificacao}::${q.expressao}`), q])).values()]
    .slice(0, 300);
}

function converterWebmonitoramento(config, avisos) {
  const saida = {};
  for (const [modulo, c] of Object.entries(config || {})) {
    if ((c.keywords || []).some((k) => /\s/.test(String(k).trim()))) {
      avisos.push("palavra_chave_com_espaco_foi_juntada");
    }
    if (modulo === "redesSociais") {
      saida[modulo] = {
        hashtags: lista(c.hashtags, hashtag, 500),
        keywords: lista(c.keywords, palavra, 500),
        perfis: lista(c.perfis, perfil, 500),
      };
    } else if (modulo === "sentimento" || modulo === "cargas") {
      if (c.keywordsEmLotes) avisos.push("palavras_chave_em_subcolecao_nao_migradas");
      const keywords = lista(c.keywords, palavra, 500);
      saida[modulo] = {
        cidadesInteresse: lista(c.cidadesInteresse, cidade, 300),
        keywords,
        query: consultas(c.query),
        topKeywords: lista(c.topKeywords, palavra, 500).filter((k) => keywords.includes(k)).slice(0, 3),
      };
    } else {
      avisos.push("webmonitoramento_modulo_ignorado");
    }
  }
  return saida;
}

function converter(doc, ctx) {
  const antigo = doc.data();
  const avisos = [];

  const uen = ctx.org.uen(antigo.uenResp);
  if (!antigo.uenResp) avisos.push("sem_uen");
  else if (!uen) avisos.push("uen_sem_par");
  const diretoria = uen
    ? ctx.org.diretoriaPorId(uen.diretoriaID)
    : ctx.org.diretoriaPorNome(antigo.diretoria);

  const times = lista(antigo.times, texto);

  const modulosAntigos = antigo.modulosContratados || {};
  const contratado = (m) =>
    Array.isArray(modulosAntigos)
      ? modulosAntigos.includes(m)
      : Boolean(modulosAntigos[m]?.ativo ?? modulosAntigos[m] === true);
  if (contratado("webMonitoramento") && !MODULOS.some((m) => m.startsWith("monitoramentoWeb") && contratado(m))) {
    avisos.push("webmonitoramento_contratado_sem_submodulo");
  }

  const tiposPermitidos = {};
  for (const [idAntigo, cfg] of Object.entries(antigo.tiposPermitidos || {})) {
    const nome = texto(ctx.tiposLegado.get(idAntigo)?.nome);
    const idAesir = ctx.tiposAesir.get(chaveNome(nome));
    if (!nome) avisos.push("tipo_sem_nome");
    else if (!idAesir) avisos.push("tipo_de_solicitacao_ainda_nao_cadastrado");
    const uenTipo = ctx.org.uen(cfg.uenId);
    const valor = Math.max(0, Number(cfg.valor) || 0);
    if (!Number.isInteger(valor)) avisos.push("valor_com_centavos");
    // Sem cadastro no AESIR, o id antigo é mantido para casar quando o tipo for migrado.
    tiposPermitidos[idAesir ?? idAntigo] = {
      ...(nome ? { nome } : {}),
      sla: Math.max(0, parseInt(cfg.sla, 10) || 0),
      valor,
      uenId: uenTipo?.id ?? "",
      ...(uenTipo ? { uenNome: uenTipo.nome } : {}),
      times: lista(cfg.times, texto),
    };
  }

  if (["documento", "empresa", "email", "telefone"].some((c) => texto(antigo[c]))) {
    avisos.push("contato_ou_documento_sem_campo_no_aesir");
  }

  // O legado não tem o vínculo com o SCI2 nem os módulos de tickets e sindicâncias;
  // para esses, aproveita o que já estava configurado no AESIR para o mesmo cliente.
  const anterior = ctx.anteriorDe(doc.id);
  const webmonitoramento = converterWebmonitoramento(antigo.webmonitoramento?.config, avisos);

  const novo = {
    nome: texto(antigo.nome),
    corSistema: /^#[0-9a-f]{6}$/i.test(antigo.clienteCor) ? antigo.clienteCor : "#3b82f6",
    uenResponsavelId: uen?.id ?? "",
    uenResponsavelNome: uen?.nome ?? "",
    diretoriaResponsavelId: diretoria?.id ?? "",
    diretoriaResponsavelNome: diretoria?.nome ?? "",
    times,
    visibilidadeTimes: Object.fromEntries(times.map((t) => [t, [t]])),
    modulosContratados: Object.fromEntries(
      MODULOS.map((m) => {
        const config =
          (MODULOS_SO_DO_AESIR.includes(m) && anterior?.modulosContratados?.[m]) || { ativo: contratado(m) };
        const prazo = m === "sindicancias" ? PRAZO_SINDICANCIA_DO_CLIENTE[doc.id] : undefined;
        return [m, prazo ? { prazo, ...config } : config];
      })
    ),
    tiposPermitidos,
    sci2_cliId: anterior?.sci2_cliId ?? null,
    sci2_cliNome: anterior?.sci2_cliNome ?? "",
    ...(typeof antigo.selPlantao === "boolean" ? { selPlantao: antigo.selPlantao } : {}),
    ...(Object.keys(webmonitoramento).length ? { webmonitoramento: { config: webmonitoramento } } : {}),
    criadoEm: antigo.criadoEm ?? doc.createTime,
    atualizadoEm: antigo.atualizadoEm ?? doc.updateTime,
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  return { id: doc.id, avisos: [...new Set(avisos)], novo };
}

/** Os clientes citados por usuários e, até completar 20, os que trazem formatos diferentes. */
function selecionarAmostra(docs, citados) {
  const escolhidos = docs.filter((d) => citados.has(d.id));
  const tracos = (d) => {
    const x = d.data();
    return [
      !x.uenResp && "sem_uen",
      x.selPlantao && "plantao",
      Array.isArray(x.modulosContratados) && x.modulosContratados.length && "modulos_em_lista",
      x.webmonitoramento?.config?.cargas && "cargas",
      !x.clienteCor && "sem_cor",
      texto(x.empresa) && "empresa",
    ].filter(Boolean);
  };
  const vistos = new Set(escolhidos.flatMap(tracos));
  const resto = docs.filter((d) => !citados.has(d.id) && !NOMES_DE_TESTE.test(d.data().nome));
  const nota = (d) =>
    tracos(d).filter((t) => !vistos.has(t)).length * 100 +
    Object.keys(d.data().tiposPermitidos || {}).length +
    Object.keys(d.data().webmonitoramento?.config || {}).length;

  while (escolhidos.length < TAMANHO_AMOSTRA && resto.length) {
    resto.sort((a, b) => nota(b) - nota(a) || a.createTime.toMillis() - b.createTime.toMillis());
    const proximo = resto.shift();
    escolhidos.push(proximo);
    tracos(proximo).forEach((t) => vistos.add(t));
  }
  return escolhidos;
}

// ---------- cópia de segurança ----------

function codificar(v) {
  if (v instanceof Timestamp) return { __ts: [v.seconds, v.nanoseconds] };
  if (v instanceof GeoPoint) return { __geo: [v.latitude, v.longitude] };
  if (Array.isArray(v)) return v.map(codificar);
  if (v && typeof v === "object") {
    // Um tipo que a cópia não sabe recriar interrompe tudo antes de apagar.
    if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error(`Tipo sem cópia: ${v.constructor?.name}`);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, codificar(x)]));
  }
  return v;
}

function decodificar(v) {
  if (v?.__ts) return new Timestamp(...v.__ts);
  if (v?.__geo) return new GeoPoint(...v.__geo);
  if (Array.isArray(v)) return v.map(decodificar);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decodificar(x)]));
  }
  return v;
}

async function restaurar(destino) {
  const copia = JSON.parse(readFileSync(arquivoRestaurar, "utf8"));
  console.log(
    `Restaurar: recriar ${copia.apagados.length}, remover ${copia.criados.length}, voltar ${copia.alterados.length} referências`
  );
  if (!gravar) return console.log("Simulação. Acrescente --gravar para aplicar.");

  const clientes = destino.collection("clientes");
  const lote = destino.batch();
  for (const id of copia.criados) lote.delete(clientes.doc(id));
  for (const { id, dados } of copia.apagados) lote.set(clientes.doc(id), decodificar(dados));
  for (const { caminho, antes } of copia.alterados) lote.update(destino.doc(caminho), antes);
  await lote.commit();
  console.log("Restaurado.");
}

// ---------- execução ----------

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

async function main() {
  const { legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} / interno -> clientes`);
  console.log(`Destino: ${nomeDestino} -> clientes`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");
  if (arquivoRestaurar) return restaurar(destino);

  const [antigos, usuarios, org, tiposLegado, atuais, tipos] = await Promise.all([
    legadoInterno.collection("clientes").get(),
    legado.collection("usuarios").select("clienteId").get(),
    carregarOrganizacao(legadoInterno, destino),
    legadoInterno.collection("tipos_solicitacao").get(),
    destino.collection("clientes").get(),
    destino.collection("config_solicitacoes").get(),
  ]);

  const nativos = atuais.docs.filter((d) => d.data().legado !== true);
  const ctx = {
    org,
    tiposLegado: new Map(tiposLegado.docs.map((d) => [d.id, d.data()])),
    tiposAesir: new Map(tipos.docs.map((d) => [chaveNome(d.data().nome), d.id])),
    anteriorDe: (idLegado) => nativos.find((d) => PARES[d.id] === idLegado)?.data(),
  };

  const citados = new Set(usuarios.docs.map((d) => d.data().clienteId).filter(Boolean));
  let selecionados = antigos.docs;
  if (ids) selecionados = selecionados.filter((d) => ids.includes(d.id));
  else if (!todos) selecionados = selecionarAmostra(selecionados, citados);

  const existentes = new Set(atuais.docs.map((d) => d.id));
  const nomes = contar(antigos.docs.map((d) => chaveNome(d.data().nome)));
  const itens = selecionados.map((doc) => {
    const item = converter(doc, ctx);
    if (nomes[chaveNome(item.novo.nome)] > 1) item.avisos.push("nome_repetido_no_legado");
    item.acao = existentes.has(item.id) ? "ja_existe" : item.novo.nome ? "criar" : "ignorado";
    return item;
  });
  const criar = itens.filter((i) => i.acao === "criar");

  // Limpeza e troca das referências.
  const apagar = limpar ? nativos : [];
  const alteracoes = [];
  const orfaos = [];
  for (const doc of apagar) {
    if ((await doc.ref.listCollections()).length) {
      throw new Error(`O cliente ${doc.id} tem subcoleções; a limpeza não foi feita.`);
    }
  }
  for (const [colecao, campo] of apagar.length ? REFERENCIAS : []) {
    const snap = await destino.collection(colecao).where(campo, "in", apagar.map((d) => d.id)).get();
    for (const doc of snap.docs) {
      const dados = doc.data();
      const velho = apagar.find((d) => d.id === dados[campo]);
      const novoId = PARES[velho.id];
      const alvo =
        criar.find((i) => i.id === novoId)?.novo ?? atuais.docs.find((d) => d.id === novoId)?.data();
      if (!alvo) {
        orfaos.push(`${colecao}/${doc.id} (${velho.data().nome})`);
        continue;
      }
      const depois = { [campo]: novoId };
      for (const [chave, antes, agora] of [
        ["clienteNome", velho.data().nome, alvo.nome],
        ["nomeCliente", velho.data().nome, alvo.nome],
        ["clienteCor", velho.data().corSistema, alvo.corSistema],
      ]) {
        if (antes && dados[chave] === antes) depois[chave] = agora;
      }
      const antes = Object.fromEntries(Object.keys(depois).map((k) => [k, dados[k]]));
      alteracoes.push({ ref: doc.ref, antes, depois });
    }
  }

  if (limpar) {
    console.log(`\nApagar (${apagar.length}): ${apagar.map((d) => d.data().nome).join(" ; ")}`);
    console.log(`Trocar referências (${alteracoes.length}):`, contar(alteracoes.map((a) => a.ref.parent.id)));
    console.log(`Ficam sem cliente (${orfaos.length}): ${orfaos.join(" ; ") || "nenhum"}`);
  }
  console.log(`\nLidos no legado: ${antigos.size} | selecionados: ${itens.length}`);
  console.log("Ações :", contar(itens.map((i) => i.acao)));
  for (const { novo, acao } of itens) {
    const modulos = MODULOS.filter((m) => novo.modulosContratados[m].ativo).length;
    console.log(
      `  [${acao}] ${novo.nome} | ${novo.uenResponsavelNome || "sem UEN"}/${novo.diretoriaResponsavelNome}` +
        ` | tipos ${Object.keys(novo.tiposPermitidos).length} | módulos ${modulos}` +
        `${novo.webmonitoramento ? " | webmonitoramento" : ""}`
    );
  }
  console.log("Avisos:", contar(itens.flatMap((i) => i.avisos)));

  console.log(
    `\nRelatório: ${salvar("clientes", itens.map((i) => ({ ...i, novo: codificar(i.novo) })))}`
  );
  // Cópia e lote são montados também na simulação, para um dado inválido aparecer antes de gravar.
  const copia = {
    apagados: apagar.map((d) => ({ id: d.id, dados: codificar(d.data()) })),
    alterados: alteracoes.map((a) => ({ caminho: a.ref.path, antes: a.antes })),
    criados: criar.map((i) => i.id),
  };
  // Um lote só: ou tudo é aplicado, ou nada.
  const colecao = destino.collection("clientes");
  const lote = destino.batch();
  for (const doc of apagar) lote.delete(doc.ref);
  for (const item of criar) lote.create(colecao.doc(item.id), item.novo);
  for (const { ref, depois } of alteracoes) lote.update(ref, depois);
  if (!gravar) return;

  console.log(`Cópia de segurança: ${salvar("backup-clientes", copia)}`);
  await lote.commit();
  console.log(`Apagados ${apagar.length}, criados ${criar.length}, referências trocadas ${alteracoes.length}.`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
