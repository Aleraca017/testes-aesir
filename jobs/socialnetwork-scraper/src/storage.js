import { webmonitoramentoDb as db, FieldValue, Timestamp } from "./firebase.js";

export const POSTS_COLLECTION = "webmonitoramento_redesSociais";
const IN_LIMIT = 30; // limite de valores do operador "in" do Firestore
const WRITE_CHUNK = 400; // limite do batch é 500

const HASHTAG_RE = /#[\p{L}\p{N}_]+/gu;

export function postKey(clienteId, externalId) {
  return `${clienteId}_instagram_${externalId}`;
}

function extractHashtags(caption) {
  const found = (caption || "").match(HASHTAG_RE) || [];
  return [...new Set(found.map((h) => h.toLocaleLowerCase("pt-BR")))];
}

/**
 * Grava posts em `webmonitoramento_redesSociais` (banco "webmonitoramento"), id aleatório.
 * Deduplicação por cliente via `chaveExterna` (`${clienteId}_instagram_${idDoPost}`),
 * consultada em lotes de 30 com "in" (campo único, sem índice composto).
 *
 * @param {{clienteId:string, clienteNome:string, rotulo:string, post:object}[]} items
 * @returns {{ added: object[] }}
 */
export async function upsertPosts(items) {
  if (!items.length) return { added: [] };

  // dedup na rodada: mesmo post, mesmo cliente, achado por termos diferentes
  const byKey = new Map();
  for (const it of items) {
    const key = postKey(it.clienteId, it.post.externalId);
    const prev = byKey.get(key);
    if (!prev) byKey.set(key, { ...it, rotulos: [it.rotulo] });
    else if (!prev.rotulos.includes(it.rotulo)) prev.rotulos.push(it.rotulo);
  }

  const keys = [...byKey.keys()];
  const col = db.collection(POSTS_COLLECTION);

  const existing = new Map(); // chaveExterna -> DocumentSnapshot
  for (let i = 0; i < keys.length; i += IN_LIMIT) {
    const snap = await col.where("chaveExterna", "in", keys.slice(i, i + IN_LIMIT)).get();
    for (const d of snap.docs) {
      const k = d.get("chaveExterna");
      if (!existing.has(k)) existing.set(k, d);
    }
  }

  const now = Timestamp.now();
  const added = [];
  const ops = [];

  for (const [key, it] of byKey) {
    const p = it.post;
    const caption = p.caption || "";
    const rotuloHashtags = it.rotulos
      .filter((r) => typeof r === "string" && r.startsWith("#"))
      .map((r) => r.toLocaleLowerCase("pt-BR"));
    const tagList = [...new Set([...extractHashtags(caption), ...rotuloHashtags])];

    const base = {
      clienteId: it.clienteId,
      clienteNome: it.clienteNome ?? null,
      fonte: "instagram",
      plataforma: "instagram",
      redeSocial: "instagram",
      chaveExterna: key,
      externalId: p.externalId,
      url: p.url,
      imageUrl: p.imageUrl,
      mediaType: p.mediaType,
      curtidas: p.likes,
      comentarios: p.comments,
      ...(tagList.length ? { hashtags: FieldValue.arrayUnion(...tagList) } : {}),
      pesquisa: it.rotulos[0] ?? null,
      pesquisas: FieldValue.arrayUnion(...it.rotulos),
      lastSeen: now,
      // só grava o autor quando conhecido (hashtag não devolve autor; não sobrescrever com null)
      ...(p.username ? { autor: p.username, username: p.username } : {}),
    };

    const snap = existing.get(key);
    if (!snap) {
      added.push(it);
      ops.push((batch) =>
        batch.set(col.doc(), {
          ...(tagList.length ? {} : { hashtags: [] }),
          ...base,
          titulo: caption ? caption.slice(0, 120) : p.title || "(sem legenda)",
          resumo: caption.slice(0, 1000),
          dataPublicacao: p.publishedAt ? Timestamp.fromDate(p.publishedAt) : now,
          recebidoEm: now,
          firstSeen: now,
        }),
      );
    } else {
      // existente: atualiza engajamento, termos e lastSeen; mantém título/resumo/datas
      ops.push((batch) => batch.set(snap.ref, base, { merge: true }));
    }
  }

  for (let i = 0; i < ops.length; i += WRITE_CHUNK) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + WRITE_CHUNK)) op(batch);
    await batch.commit();
  }
  return { added };
}
