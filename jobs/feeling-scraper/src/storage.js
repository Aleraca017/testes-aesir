import { createHash } from "node:crypto";
import { webmonitoramentoDb as db, FieldValue, Timestamp } from "./firebase.js";
import { norm } from "./config.js";
import { enrich, pool, MAX_TEXTO_GRAVADO } from "./articles.js";
import { parseExpression, satisfies } from "./relevance.js";
import { classificarSentimento } from "./gemini.js";

/** Campos do sentimento para gravar no documento (vazio se não classificou). */
async function sentimentoFields(dados) {
  const s = await classificarSentimento(dados);
  return s ? { sentimento: s.sentimento, sentimentoMotivo: s.motivo, sentimentoOrigem: "gemini" } : {};
}

// Mesma coleção que o feed de Sentimento já lê (banco "webmonitoramento").
export const NEWS_COLLECTION = "webmonitoramento";
export const ORIGEM = "google_news";
const IN_LIMIT = 30; // limite do operador "in"
const WRITE_CHUNK = 400; // limite do batch é 500
const DRY_RUN = process.env.DRY_RUN === "1";
const ENRIQUECER = process.env.ENRIQUECER !== "0"; // abre cada matéria nova (texto + URL do veículo)
const FILTRAR = process.env.FILTRO_RELEVANCIA !== "0"; // confere a expressão no título + texto
const PARALELO = Number(process.env.ENRIQUECER_PARALELO) || 1;

/** Chave de identificação da notícia por cliente: o guid do Google News é estável por matéria. */
export function newsKey(clienteId, guid) {
  return `${clienteId}_${ORIGEM}_${createHash("sha1").update(guid).digest("hex")}`;
}

const words = (s) => norm(s).replace(/[^a-z0-9]+/g, " ");

/** Keywords do cliente presentes no título ou no texto (palavra inteira, sem acento/caixa). */
function matchKeywords(texto, keywords) {
  const set = new Set(words(texto).split(" "));
  return [...new Set(keywords.map((k) => k.toLocaleLowerCase("pt-BR")).filter((k) => set.has(words(k).trim())))];
}

function countOf(haystack, needle) {
  let n = 0;
  for (let i = haystack.indexOf(needle); i >= 0; i = haystack.indexOf(needle, i + needle.length)) n++;
  return n;
}

/** Cidade de interesse mais citada (menção no título vale 5x). Palavra inteira, sem acento/caixa. */
function matchCidade(titulo, texto, cidades) {
  const t = ` ${words(titulo)} `;
  const x = ` ${words(texto)} `;
  let best = null;
  for (const c of cidades) {
    const needle = ` ${words(c.key).trim()} `;
    const score = countOf(t, needle) * 5 + countOf(x, needle);
    if (score > 0 && (!best || score > best.score)) best = { ...c, score };
  }
  return best;
}

/**
 * Grava notícias em `webmonitoramento` (id aleatório). Dedup por cliente via `chaveExterna`
 * (consulta com "in", 30 por vez; campo único, sem índice composto). Só as notícias NOVAS são
 * abertas (texto + URL do veículo) e conferidas contra a expressão da busca; as reprovadas não são
 * gravadas (nada é persistido sobre elas). Existente: só atualiza pesquisas e lastSeen.
 * @param {{cliente: object, expressao: string, item: object}[]} entries
 */
export async function upsertNews(entries) {
  const out = { added: 0, updated: 0, adiadas: 0, semTexto: 0, descartadas: 0, classificadas: 0 };
  if (!entries.length) return out;

  // dedup dentro da rodada: mesma matéria, mesmo cliente, achada por buscas diferentes
  const byKey = new Map();
  for (const e of entries) {
    const key = newsKey(e.cliente.clienteId, e.item.guid);
    if (!byKey.has(key)) byKey.set(key, { item: e.item, variants: [] });
    const v = byKey.get(key).variants;
    if (!v.some((x) => x.expressao === e.expressao)) v.push({ cliente: e.cliente, expressao: e.expressao });
  }

  const keys = [...byKey.keys()];
  const col = db.collection(NEWS_COLLECTION);
  const existing = new Map();
  for (let i = 0; i < keys.length; i += IN_LIMIT) {
    const snap = await col.where("chaveExterna", "in", keys.slice(i, i + IN_LIMIT)).get();
    for (const d of snap.docs) if (!existing.has(d.get("chaveExterna"))) existing.set(d.get("chaveExterna"), d);
  }

  const novas = keys.filter((k) => !existing.has(k)); // ainda não gravadas

  // abre as matérias novas (uma vez por matéria, mesmo que sirva a vários clientes)
  if (ENRIQUECER && novas.length) {
    const unicos = [...new Map(novas.map((k) => [byKey.get(k).item.guid, byKey.get(k).item])).values()];
    await pool(unicos, PARALELO, (item) => enrich(item));
  }

  const now = Timestamp.now();
  const ops = [];
  let exemplos = 0;

  for (const [key, e] of byKey) {
    const snap = existing.get(key);
    if (snap) {
      out.updated++;
      const pesquisas = e.variants.map((v) => v.expressao);
      // sem sentimento ainda (falhou antes ou é anterior à classificação): classifica agora com o que está gravado
      const sent = snap.get("sentimento")
        ? {}
        : await sentimentoFields({
            titulo: snap.get("titulo"),
            texto: snap.get("Texto"),
            classificacao: snap.get("classificacao"),
            expressao: snap.get("pesquisa"),
          });
      if (sent.sentimento) out.classificadas++;
      ops.push((b) => b.set(snap.ref, { pesquisas: FieldValue.arrayUnion(...pesquisas), lastSeen: now, ...sent }, { merge: true }));
      continue;
    }
    const { item } = e;
    const art = ENRIQUECER ? await enrich(item) : { url: null, texto: "", ok: false, adiar: false };
    if (art.adiar) {
      out.adiadas++; // Google limitou: não grava sem texto, tenta de novo na próxima rodada
      continue;
    }
    if (ENRIQUECER && !art.ok) out.semTexto++;

    // relevância: a matéria precisa satisfazer a expressão (título + texto) de ao menos uma das buscas
    const busca = `${item.titulo}\n${art.texto}`; // keywords/cidade/relevância no texto completo, não só no gravado
    const aprovadas = FILTRAR ? e.variants.filter((v) => satisfies(parseExpression(v.expressao), busca)) : e.variants;
    if (!aprovadas.length) {
      out.descartadas++; // não grava nada: só deixa de inserir
      if (DRY_RUN) console.log(`[dry-run] descartada (fora da expressão): ${item.titulo.slice(0, 90)}`);
      continue;
    }

    const cliente = aprovadas[0].cliente;
    const expressoes = aprovadas.map((v) => v.expressao);
    const texto = art.texto.slice(0, MAX_TEXTO_GRAVADO);
    const cidade = matchCidade(item.titulo, art.texto, cliente.cidades);
    const pub = item.publishedAt ? Timestamp.fromDate(item.publishedAt) : now;
    const sent = await sentimentoFields({
      titulo: item.titulo,
      texto: art.texto,
      classificacao: cliente.classificacao,
      expressao: expressoes[0],
    });
    if (sent.sentimento) out.classificadas++;
    const doc = {
      clienteId: cliente.clienteId,
      clienteNome: cliente.clienteNome || null,
      origem: ORIGEM,
      chaveExterna: key,
      titulo: item.titulo,
      resumo: texto ? texto.replace(/\s+/g, " ").slice(0, 280) : item.titulo,
      ...(texto ? { Texto: texto } : {}),
      textoDisponivel: Boolean(texto),
      fonte: item.fonte || "Google Notícias",
      fonteUrl: item.fonteUrl,
      urlNoticia: art.url || item.url,
      urlGoogle: item.url,
      classificacao: cliente.classificacao || "Sem classificação",
      pesquisa: expressoes[0],
      pesquisas: expressoes,
      "palavras-chave": matchKeywords(busca, cliente.keywords),
      ...(cidade ? { cidade: cidade.cidade, uf: cidade.uf } : {}),
      dataPublicacao: pub,
      timestampPublicacao: pub,
      recebidoEm: now,
      firstSeen: now,
      lastSeen: now,
      ...sent, // sentimento, sentimentoMotivo, sentimentoOrigem (ausentes se o Gemini não classificou)
    };
    out.added++;
    if (DRY_RUN && exemplos++ < 3) {
      const show = { ...doc, Texto: doc.Texto ? `${doc.Texto.length} chars: ${doc.Texto.slice(0, 120)}…` : undefined };
      console.log("[dry-run] exemplo:", JSON.stringify(show, (k, v) => (v?.toDate ? v.toDate().toISOString() : v)));
    }
    ops.push((b) => b.set(col.doc(), doc));
  }

  if (DRY_RUN) {
    console.log(
      `[dry-run] NÃO gravou: ${out.added} novo(s), ${out.updated} já existente(s), ${out.descartadas} descartada(s), ${out.semTexto} sem texto, ${out.adiadas} adiada(s)`,
    );
    return out;
  }
  for (let i = 0; i < ops.length; i += WRITE_CHUNK) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + WRITE_CHUNK)) op(batch);
    await batch.commit();
  }
  return out;
}
