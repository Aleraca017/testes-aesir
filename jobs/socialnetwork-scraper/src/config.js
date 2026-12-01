import { db } from "./firebase.js";

export const CLIENTES_COLLECTION = "clientes";

/** Quantos posts buscar por hashtag / por perfil em cada rodada. */
export const MAX_POSTS_POR_TERMO = 25;

/** Clientes de teste: usados apenas quando SEARCH_SOURCE=hardcoded. */
const CLIENTES_HARDCODED = [
  {
    clienteId: "cliente-teste",
    clienteNome: "Cliente Teste",
    redesSociais: {
      hashtags: ["#futebol", "#cerveja"],
      perfis: ["natgeo", "instagram"],
      keywords: [],
    },
  },
];

/**
 * Carrega os clientes ativos com o módulo `monitoramentoWebRedesSociais` contratado:
 *   - Filtra `modulosContratados.monitoramentoWebRedesSociais.ativo == true`
 *   - Projeta apenas `nome` e `webmonitoramento.config.redesSociais` para economizar leitura/rede
 */
export async function loadClientes() {
  if (process.env.SEARCH_SOURCE === "hardcoded") {
    console.log("[config] SEARCH_SOURCE=hardcoded; usando clientes de teste");
    return CLIENTES_HARDCODED;
  }

  const snap = await db
    .collection(CLIENTES_COLLECTION)
    .where("modulosContratados.monitoramentoWebRedesSociais.ativo", "==", true)
    .select("nome", "webmonitoramento.config.redesSociais")
    .get();

  const clientes = [];

  for (const doc of snap.docs) {
    const data = doc.data() || {};
    const rawRedes = data?.webmonitoramento?.config?.redesSociais;
    if (!rawRedes || typeof rawRedes !== "object") continue;

    const hashtags = Array.isArray(rawRedes.hashtags) ? rawRedes.hashtags : [];
    const perfis = Array.isArray(rawRedes.perfis) ? rawRedes.perfis : [];
    const keywords = Array.isArray(rawRedes.keywords) ? rawRedes.keywords : [];

    if (!hashtags.length && !perfis.length) continue;

    clientes.push({
      clienteId: doc.id,
      clienteNome: typeof data.nome === "string" ? data.nome.trim() : "",
      redesSociais: {
        hashtags,
        perfis,
        keywords,
      },
    });
  }

  console.log(
    `[config] ${clientes.length}/${snap.size} cliente(s) ativo(s) possuem perfis ou hashtags configurados`,
  );

  return clientes;
}

const cleanHashtag = (v) => String(v || "").trim().replace(/^#+/, "").replace(/\s+/g, "").toLowerCase();
const cleanPerfil = (v) => String(v || "").trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase();

/**
 * Agrupa por termo: se dois clientes monitoram a mesma hashtag/perfil, a página é lida uma
 * única vez e o resultado é distribuído aos clientes inscritos.
 * @returns {{ tipo: "hashtag"|"perfil", termo: string, rotulo: string, clientes: {clienteId:string, clienteNome:string}[] }[]}
 */
export async function loadTargets() {
  const clientes = await loadClientes();
  const map = new Map();

  const add = (tipo, termo, rotulo, cliente) => {
    if (!termo) return;
    const key = `${tipo}::${termo}`;
    if (!map.has(key)) map.set(key, { tipo, termo, rotulo, clientes: [] });
    const t = map.get(key);
    if (!t.clientes.some((c) => c.clienteId === cliente.clienteId)) {
      t.clientes.push({ clienteId: cliente.clienteId, clienteNome: cliente.clienteNome });
    }
  };

  for (const c of clientes) {
    for (const h of c.redesSociais?.hashtags || []) add("hashtag", cleanHashtag(h), `#${cleanHashtag(h)}`, c);
    for (const p of c.redesSociais?.perfis || []) add("perfil", cleanPerfil(p), `@${cleanPerfil(p)}`, c);
  }

  const targets = [...map.values()];
  const qtdPerfis = targets.filter((t) => t.tipo === "perfil").length;
  const qtdHashtags = targets.filter((t) => t.tipo === "hashtag").length;
  console.log(
    `[config] ${targets.length} alvo(s) único(s) consolidado(s) (${qtdPerfis} perfis, ${qtdHashtags} hashtags)`,
  );

  return targets;
}
