// Migra usuários do inteligencia-odeen (Auth + `usuarios`) para o AESIR (Auth + `usuarios`/`usuarios_clientes`).
//
//   node scripts/migracao/usuarios.mjs                          simulação da amostra (20 internos + 20 de cliente)
//   node scripts/migracao/usuarios.mjs --gravar                 grava a amostra
//   node scripts/migracao/usuarios.mjs --todos                  todos
//   node scripts/migracao/usuarios.mjs --ids=a,b                apenas os uids informados
//   node scripts/migracao/usuarios.mjs --desfazer=ARQ --gravar  remove o que uma gravação criou
//
// O uid e a senha são mantidos (importação do hash). As chaves de hash do projeto antigo são lidas na
// hora, ficam só na memória e nunca são impressas nem gravadas. Se o e-mail já existe no AESIR com
// outro uid, a conta do AESIR fica e o documento dela recebe `legadoUid`.
// Permissões e grupos de acesso não são migrados: são configurados de novo no AESIR. Os antigos
// ficam só no relatório, para consulta.

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { conectar } from "./lib/conexao.mjs";
import { chaveNome, texto } from "./lib/normalizar.mjs";
import { carregarOrganizacao } from "./lib/organizacao.mjs";
import { salvar } from "./lib/relatorio.mjs";

const TAMANHO_AMOSTRA = 20; // por coleção
const LIMITE_FOTO = 5 * 1024 * 1024;

const argumentos = process.argv.slice(2);
const gravar = argumentos.includes("--gravar");
const todos = argumentos.includes("--todos");
const valorDe = (opcao) => argumentos.find((a) => a.startsWith(opcao))?.slice(opcao.length);
const ids = valorDe("--ids=")?.split(",").filter(Boolean);
const arquivoDesfazer = valorDe("--desfazer=");

const desconhecido = argumentos.find(
  (a) => !["--gravar", "--todos"].includes(a) && !/^--(ids|desfazer)=/.test(a)
);
if (desconhecido) {
  console.error(`Opção desconhecida: ${desconhecido}`);
  process.exit(1);
}

async function listarContas(app) {
  const contas = [];
  let pagina;
  do {
    const r = await getAuth(app).listUsers(1000, pagina);
    contas.push(...r.users);
    pagina = r.pageToken;
  } while (pagina);
  return contas;
}

/** Parâmetros que permitem ao AESIR conferir as senhas criadas no projeto antigo. */
async function lerHash(app) {
  const { access_token } = await app.options.credential.getAccessToken();
  const resposta = await fetch(
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${app.options.credential.projectId}/config`,
    { headers: { Authorization: `Bearer ${access_token}` } }
  );
  const h = (await resposta.json()).signIn?.hashConfig;
  if (!resposta.ok || h?.algorithm !== "SCRYPT" || !h.signerKey) {
    throw new Error("Não foi possível ler os parâmetros de hash do projeto antigo.");
  }
  return {
    algorithm: "SCRYPT",
    key: Buffer.from(h.signerKey, "base64"),
    saltSeparator: Buffer.from(h.saltSeparator || "", "base64"),
    rounds: h.rounds,
    memoryCost: h.memoryCost,
  };
}

// ---------- fotos ----------

function localizarFoto(url, projeto) {
  const m = /^https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/([^?]+)/.exec(url || "");
  // Só baixa do Storage do próprio projeto antigo.
  return m && m[1].startsWith(`${projeto}.`) ? { bucket: m[1], caminho: decodeURIComponent(m[2]) } : null;
}

function formatoDaImagem(b) {
  if (b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return { ext: "png", tipo: "image/png" };
  if (b.subarray(0, 3).toString("hex") === "ffd8ff") return { ext: "jpg", tipo: "image/jpeg" };
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") {
    return { ext: "webp", tipo: "image/webp" };
  }
  return null;
}

/** Copia para o mesmo caminho e formato de URL usados em src/lib/avatar-server.js. */
async function copiarFoto(origem, uid, storageLegado, bucket) {
  const [buffer] = await storageLegado.bucket(origem.bucket).file(origem.caminho).download();
  const formato = formatoDaImagem(buffer);
  if (!formato || buffer.length > LIMITE_FOTO) return null;

  const caminho = `avatares/${uid}/avatar_${Date.now()}_${randomUUID().slice(0, 8)}.${formato.ext}`;
  const token = randomUUID();
  await bucket.file(caminho).save(buffer, {
    resumable: false,
    contentType: formato.tipo,
    metadata: {
      contentType: formato.tipo,
      cacheControl: "public, max-age=31536000, immutable",
      metadata: { firebaseStorageDownloadTokens: token, uid, updatedAt: new Date().toISOString() },
    },
  });
  return {
    avatarUrl: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}`,
    avatarStoragePath: caminho,
  };
}

// ---------- conversão ----------

function converter(conta, antigo, ctx) {
  const avisos = [];
  const cliente = antigo.permissao === "Cliente";
  const nome = texto(antigo.nome) || texto(conta.displayName);
  const role = cliente ? "cliente" : conta.customClaims?.admin === true ? "adm" : "operador";
  let campos;
  let pendente = false;

  if (cliente) {
    const dados = ctx.clientes.get(antigo.clienteId);
    if (!antigo.clienteId) avisos.push("usuario_de_cliente_sem_cliente");
    else if (!dados) {
      avisos.push("cliente_ainda_nao_migrado");
      pendente = true;
    }
    const time = texto(antigo.timeCliente);
    if (time && dados && !dados.times?.includes(time)) avisos.push("time_fora_da_lista_do_cliente");
    campos = {
      clienteId: dados ? antigo.clienteId : null,
      clienteNome: dados?.nome ?? null,
      clienteCor: dados?.corSistema ?? null,
      timeCliente: time || null,
      grupoAcessoId: null,
      uenId: null,
      uenNome: null,
      diretoriaId: null,
      diretoriaNome: null,
    };
  } else {
    // No AESIR, ter clienteId faz a conta ser tratada como de cliente e barrada na plataforma.
    if (antigo.clienteId) avisos.push("interno_estava_ligado_a_um_cliente");
    const uen = ctx.org.uen(antigo.uenId);
    if (antigo.uenId && !uen) avisos.push("uen_sem_par");
    const diretoria = uen
      ? ctx.org.diretoriaPorId(uen.diretoriaID)
      : ctx.org.diretoriaPorNome(antigo.diretoria);

    const trocaCom = Object.fromEntries(
      Object.entries(antigo.trocaCom || {})
        .filter(([, ligado]) => ligado === true)
        .map(([uid]) => [ctx.uidNoAesir(uid), true])
    );

    campos = {
      clienteId: null,
      clienteNome: null,
      clienteCor: null,
      timeCliente: null,
      grupoAcessoId: null,
      uenId: uen?.id ?? null,
      uenNome: uen?.nome ?? null,
      diretoriaId: diretoria?.id ?? null,
      diretoriaNome: diretoria?.nome ?? null,
      notificacoes: { octadesk: antigo.notificacoes?.notify_octa === true, tickets: false },
      ...(Object.keys(trocaCom).length ? { trocaCom } : {}),
    };
  }

  if (antigo.senhaAlterada === false && !conta.disabled) avisos.push("ainda_usa_a_senha_padrao");
  if (!conta.passwordHash) {
    avisos.push("conta_sem_senha");
    pendente = true;
  }

  const novo = {
    tipoUsuario: cliente ? "cliente" : "interno",
    nome,
    email: conta.email.toLowerCase(),
    cargo: texto(antigo.cargo) || texto(antigo.time?.cargo),
    ...campos,
    criadoEm: antigo.criadoEm ?? Timestamp.fromDate(new Date(conta.metadata.creationTime)),
    // Marca o que veio do inteligencia-odeen.
    legado: true,
  };

  return {
    id: conta.uid,
    colecao: cliente ? "usuarios_clientes" : "usuarios",
    role,
    desativada: conta.disabled,
    avisos,
    permissoesAntigas: Object.entries(antigo.spermissoes || {}).filter(([, v]) => v === true).map(([k]) => k),
    grupoAntigo: ctx.grupos.get(antigo.grupoId) ?? null,
    fotoAntiga: localizarFoto(antigo.img, ctx.projetoLegado),
    pendente: pendente || !nome,
    novo,
  };
}

/** Primeiro quem traz uma característica ainda não vista; no empate, quem entrou por último. */
function selecionarAmostra(pessoas) {
  const tracos = ({ conta, antigo }) =>
    [
      conta.customClaims?.admin === true && "adm",
      conta.disabled && "desativada",
      antigo.permissao === "Cliente" ? `cliente:${antigo.clienteId}` : `perfil:${antigo.permissao}`,
      antigo.permissao !== "Cliente" && `uen:${antigo.uenId || "nenhuma"}`,
      antigo.permissao !== "Cliente" && antigo.clienteId && "interno_ligado_a_cliente",
      antigo.img && "foto",
      antigo.timeCliente && `time:${antigo.timeCliente}`,
      Object.keys(antigo.trocaCom || {}).length && "troca",
      antigo.senhaAlterada === false && "senha_padrao",
      !conta.metadata.lastSignInTime && "nunca_entrou",
    ].filter(Boolean);
  const ultimoAcesso = (p) => Date.parse(p.conta.metadata.lastSignInTime || 0) || 0;

  const resto = [...pessoas];
  const escolhidos = [];
  const vistos = new Set();
  while (escolhidos.length < TAMANHO_AMOSTRA && resto.length) {
    const nota = (p) => tracos(p).filter((t) => !vistos.has(t)).length;
    resto.sort((a, b) => nota(b) - nota(a) || ultimoAcesso(b) - ultimoAcesso(a));
    const proximo = resto.shift();
    escolhidos.push(proximo);
    tracos(proximo).forEach((t) => vistos.add(t));
  }
  return escolhidos;
}

async function desfazer(appDestino, destino, bucket) {
  const m = JSON.parse(readFileSync(arquivoDesfazer, "utf8"));
  console.log(
    `Desfazer: remover ${m.contas.length} contas, ${m.documentos.length} documentos, ` +
      `${m.fotos.length} fotos e ${m.vinculados.length} vínculos`
  );
  if (!gravar) return console.log("Simulação. Acrescente --gravar para aplicar.");

  if (m.contas.length) await getAuth(appDestino).deleteUsers(m.contas);
  const lote = destino.batch();
  m.documentos.forEach((caminho) => lote.delete(destino.doc(caminho)));
  m.vinculados.forEach((caminho) => lote.update(destino.doc(caminho), { legadoUid: FieldValue.delete() }));
  await lote.commit();
  for (const foto of m.fotos) await bucket.file(foto).delete({ ignoreNotFound: true });
  console.log("Desfeito.");
}

const contar = (itens) =>
  Object.fromEntries(
    [...itens.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])
  );

// ---------- execução ----------

async function main() {
  const { appLegado, appDestino, legado, legadoInterno, destino, nomeOrigem, nomeDestino } = conectar();
  const storageLegado = getStorage(appLegado);
  const nomeBucket = String(process.env.FIREBASE_STORAGE_BUCKET || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^gs:\/\//i, "")
    .replace(/\/+$/, "");
  const bucket = getStorage(appDestino).bucket(nomeBucket);

  console.log(`Origem : ${nomeOrigem.split(" / ")[0]} (Auth + usuarios)`);
  console.log(`Destino: ${nomeDestino} (Auth + usuarios / usuarios_clientes)`);
  console.log(gravar ? "Modo   : GRAVAÇÃO" : "Modo   : simulação (nada será gravado)");
  if (arquivoDesfazer) return desfazer(appDestino, destino, bucket);

  const [contasAntigas, contasNovas, docsAntigos, internos, deClientes, clientes, grupos, org] =
    await Promise.all([
      listarContas(appLegado),
      listarContas(appDestino),
      legado.collection("usuarios").get(),
      destino.collection("usuarios").get(),
      destino.collection("usuarios_clientes").get(),
      destino.collection("clientes").get(),
      legado.collection("grupos_acesso").get(),
      carregarOrganizacao(legadoInterno, destino),
    ]);

  const antigos = new Map(docsAntigos.docs.map((d) => [d.id, d.data()]));
  const porEmail = new Map(contasNovas.map((c) => [c.email?.toLowerCase(), c]));
  const uidsNovos = new Set(contasNovas.map((c) => c.uid));
  const docsNovos = new Map([...internos.docs, ...deClientes.docs].map((d) => [d.id, d]));
  const conflito = (conta) => {
    const outra = porEmail.get(conta.email.toLowerCase());
    return outra && outra.uid !== conta.uid ? outra : null;
  };
  const uidNovoPorAntigo = new Map(
    contasAntigas.flatMap((c) => (conflito(c) ? [[c.uid, conflito(c).uid]] : []))
  );
  const ctx = {
    org,
    clientes: new Map(clientes.docs.map((d) => [d.id, d.data()])),
    grupos: new Map(grupos.docs.map((d) => [d.id, d.data().nome])),
    projetoLegado: appLegado.options.credential.projectId,
    uidNoAesir: (uid) => uidNovoPorAntigo.get(uid) ?? uid,
  };

  // Quem já tem o mesmo e-mail no AESIR só é vinculado, nunca importado.
  const comDocumento = contasAntigas.filter((c) => c.email && antigos.has(c.uid));
  const vinculos = comDocumento.flatMap((conta) => {
    const outra = conflito(conta);
    const doc = outra && docsNovos.get(outra.uid);
    return doc && !doc.data().legadoUid ? [{ ref: doc.ref, legadoUid: conta.uid }] : [];
  });

  let pessoas = comDocumento
    .filter((c) => !conflito(c))
    .map((conta) => ({ conta, antigo: antigos.get(conta.uid) }));
  if (ids) pessoas = pessoas.filter((p) => ids.includes(p.conta.uid));
  else if (!todos) {
    pessoas = [false, true].flatMap((deCliente) =>
      selecionarAmostra(pessoas.filter((p) => (p.antigo.permissao === "Cliente") === deCliente))
    );
  }

  const itens = [];
  for (const { conta, antigo } of pessoas) {
    const item = converter(conta, antigo, ctx);
    item.temConta = uidsNovos.has(item.id);
    item.acao = item.temConta && docsNovos.has(item.id) ? "ja_existe" : item.pendente ? "ignorado" : "criar";
    if (item.acao === "criar" && item.fotoAntiga) {
      const [existe] = await storageLegado.bucket(item.fotoAntiga.bucket).file(item.fotoAntiga.caminho).exists();
      if (!existe) {
        item.avisos.push("foto_nao_encontrada");
        item.fotoAntiga = null;
      }
    }
    itens.push({ ...item, conta });
  }
  const criar = itens.filter((i) => i.acao === "criar");
  const hash = await lerHash(appLegado);

  console.log(`\nContas no legado: ${contasAntigas.length} | selecionadas: ${itens.length}`);
  console.log(`E-mail já existente no AESIR: ${uidNovoPorAntigo.size} (vincular agora: ${vinculos.length})`);
  console.log("Ações       :", contar(itens.map((i) => i.acao)));
  console.log("Coleção     :", contar(criar.map((i) => i.colecao)));
  console.log("Perfil      :", contar(criar.map((i) => `${i.role}${i.desativada ? " (desativada)" : ""}`)));
  console.log("Com foto    :", criar.filter((i) => i.fotoAntiga).length);
  console.log("Avisos      :", contar(itens.flatMap((i) => i.avisos)));
  console.log(`\nRelatório: ${salvar("usuarios", itens.map(({ conta, pendente, ...item }) => item))}`);

  const montarLote = (fotos, falhas) => {
    const lote = destino.batch();
    const documentos = [];
    for (const item of criar) {
      if (falhas.has(item.id)) continue;
      const ref = destino.collection(item.colecao).doc(item.id);
      lote.create(ref, { ...item.novo, ...fotos.get(item.id) });
      documentos.push(ref.path);
    }
    for (const { ref, legadoUid } of vinculos) lote.update(ref, { legadoUid });
    return { lote, documentos };
  };
  // Montado também na simulação, para um dado inválido aparecer antes de gravar.
  montarLote(new Map(), new Set());
  if (!gravar) return;

  const fotos = new Map();
  for (const item of criar) {
    if (!item.fotoAntiga) continue;
    const copia = await copiarFoto(item.fotoAntiga, item.id, storageLegado, bucket).catch((erro) => {
      console.warn(`Foto não copiada (${item.id}): ${erro.code || erro.message}`);
      return null;
    });
    if (copia) fotos.set(item.id, copia);
  }

  const novasContas = criar.filter((i) => !i.temConta);
  const manifesto = {
    contas: novasContas.map((i) => i.id),
    documentos: criar.map((i) => `${i.colecao}/${i.id}`),
    vinculados: vinculos.map((v) => v.ref.path),
    fotos: [...fotos.values()].map((f) => f.avatarStoragePath),
  };
  console.log(`Para desfazer: ${salvar("backup-usuarios", manifesto)}`);

  const registros = novasContas.map(({ id, conta, role, novo }) => ({
    uid: id,
    email: novo.email,
    emailVerified: conta.emailVerified,
    displayName: texto(conta.displayName) || novo.nome,
    disabled: conta.disabled,
    customClaims: { role },
    ...(fotos.get(id) ? { photoURL: fotos.get(id).avatarUrl } : {}),
    passwordHash: Buffer.from(conta.passwordHash, "base64"),
    passwordSalt: Buffer.from(conta.passwordSalt, "base64"),
    metadata: {
      creationTime: conta.metadata.creationTime,
      ...(conta.metadata.lastSignInTime ? { lastSignInTime: conta.metadata.lastSignInTime } : {}),
    },
  }));
  const falhas = new Set();
  if (registros.length) {
    const resultado = await getAuth(appDestino).importUsers(registros, { hash });
    for (const { index, error } of resultado.errors) {
      falhas.add(registros[index].uid);
      console.warn(`Conta não importada (${registros[index].uid}): ${error.code}`);
    }
    console.log(`Contas importadas: ${resultado.successCount} | falhas: ${resultado.failureCount}`);
  }

  const { lote, documentos } = montarLote(fotos, falhas);
  await lote.commit();
  console.log(`Documentos criados: ${documentos.length} | vínculos: ${vinculos.length}`);
}

main().catch((erro) => {
  console.error("Falha na migração:", erro.code || "", erro.message);
  process.exit(1);
});
