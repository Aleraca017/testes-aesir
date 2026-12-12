import { db } from "./firebase.js";

export const CLIENTES_COLLECTION = "clientes";
export const MAX_ITENS_POR_QUERY = Number(process.env.MAX_ITENS_POR_QUERY) || 50;
export const JANELA = process.env.FEELING_JANELA || "60d"; // idade máxima das notícias (formato Google: 6h, 1d, 7d)

/** Config de teste: usada só com SEARCH_SOURCE=hardcoded. Mesmo formato de webmonitoramento.config.sentimento. */
const CLIENTES_HARDCODED = [
  {
    clienteId: "cliente-teste",
    clienteNome: "Cliente de teste",
    config: {
      cidadesInteresse: ["Recife - PE", "São Paulo - SP"],
      keywords: ["entregador", "motoboy", "crime"],
      query: [{ classificacao: "Delivery Platform", expressao: "rappi OR ifood" }],
    },
  },
];

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Lê os clientes com o módulo de sentimento ativo (projeta só nome + config.sentimento).
 * @returns {Promise<{clienteId, clienteNome, config}[]>}
 */
async function loadClientes() {
  if (process.env.SEARCH_SOURCE === "hardcoded") {
    console.log("[config] SEARCH_SOURCE=hardcoded; usando config de teste");
    return CLIENTES_HARDCODED;
  }
  const snap = await db
    .collection(CLIENTES_COLLECTION)
    .where("modulosContratados.monitoramentoWebSentimento.ativo", "==", true)
    .select("nome", "webmonitoramento.config.sentimento")
    .get();
  return snap.docs.map((d) => {
    const x = d.data() || {};
    return {
      clienteId: d.id,
      clienteNome: typeof x.nome === "string" ? x.nome.trim() : "",
      config: x?.webmonitoramento?.config?.sentimento || {},
    };
  });
}

/**
 * Agrupa por expressão: a mesma busca de vários clientes é feita UMA vez no Google News e o
 * resultado é distribuído. Cada cliente mantém sua classificação, keywords e cidades.
 * @returns {Promise<{expressao, clientes: {clienteId, clienteNome, classificacao, keywords, cidades}[]}[]>}
 */
export async function loadTargets() {
  const clientes = await loadClientes();
  const byExpr = new Map();
  let comQuery = 0;

  for (const c of clientes) {
    const queries = Array.isArray(c.config?.query) ? c.config.query : [];
    const keywords = (Array.isArray(c.config?.keywords) ? c.config.keywords : []).filter((k) => typeof k === "string" && k.trim());
    const cidades = (Array.isArray(c.config?.cidadesInteresse) ? c.config.cidadesInteresse : [])
      .map((s) => {
        const m = String(s).match(/^(.*?)\s*-\s*([A-Za-z]{2})$/); // "Recife - PE"
        return m ? { cidade: m[1].trim(), uf: m[2].toUpperCase(), key: norm(m[1]) } : null;
      })
      .filter((x) => x && x.key);
    let tem = false;

    for (const q of queries) {
      const expressao = typeof q?.expressao === "string" ? q.expressao.trim() : "";
      const classificacao = typeof q?.classificacao === "string" ? q.classificacao.trim() : "";
      if (!expressao) continue;
      const key = norm(expressao);
      if (!byExpr.has(key)) byExpr.set(key, { expressao, clientes: [] });
      const t = byExpr.get(key);
      if (!t.clientes.some((x) => x.clienteId === c.clienteId && x.classificacao === classificacao)) {
        t.clientes.push({ clienteId: c.clienteId, clienteNome: c.clienteNome, classificacao, keywords, cidades });
      }
      tem = true;
    }
    if (tem) comQuery++;
  }

  const targets = [...byExpr.values()];
  console.log(`[config] ${targets.length} busca(s) única(s) de ${comQuery}/${clientes.length} cliente(s) com módulo de sentimento ativo`);
  return targets;
}

export { norm };
