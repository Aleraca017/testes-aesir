import { webmonitoramentoDb as db, FieldValue, Timestamp } from "./firebase.js";
import { listingKey } from "./models.js";

export const LISTINGS_COLLECTION = "webmonitoramento_marketplace";
const IN_LIMIT = 30; // limite de valores do operador "in" do Firestore
const WRITE_CHUNK = 400; // limite do batch é 500

/**
 * Grava os anúncios em `webmonitoramento_marketplace` (banco "webmonitoramento"), com id
 * aleatório do Firestore. A deduplicação é feita por cliente pelo campo `chaveExterna`
 * (`${clienteId}_${fonte}_${idNoMarketplace}`), consultado em lotes de 30 com "in".
 * Retorna { added: Listing[], priceDrops: {listing, previousPrice}[] }.
 */
export async function upsertListings(listings) {
  if (!Array.isArray(listings) || listings.length === 0) {
    return { added: [], priceDrops: [] };
  }

  // dedup dentro da própria rodada (mesmo anúncio para o mesmo cliente)
  const byKey = new Map();
  for (const l of listings) {
    const k = listingKey(l);
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, {
        ...l,
        allSearchIds: l.searchId ? [l.searchId] : [],
        allPesquisas: l.pesquisa ? [l.pesquisa] : [],
      });
    } else {
      if (l.searchId && !prev.allSearchIds.includes(l.searchId)) {
        prev.allSearchIds.push(l.searchId);
      }
      if (l.pesquisa && !prev.allPesquisas.includes(l.pesquisa)) {
        prev.allPesquisas.push(l.pesquisa);
      }
    }
  }

  const keys = [...byKey.keys()];
  const col = db.collection(LISTINGS_COLLECTION);

  // 1) quais já existem
  const existing = new Map(); // chaveExterna -> DocumentSnapshot
  for (let i = 0; i < keys.length; i += IN_LIMIT) {
    const snap = await col.where("chaveExterna", "in", keys.slice(i, i + IN_LIMIT)).get();
    for (const d of snap.docs) {
      const k = d.get("chaveExterna");
      if (!existing.has(k)) existing.set(k, d);
    }
  }

  // 2) monta as gravações
  const now = Timestamp.now();
  const added = [];
  const priceDrops = [];
  const ops = [];

  for (const [key, l] of byKey) {
    const base = {
      clienteId: l.clienteId ?? null,
      clienteNome: l.clienteNome ?? null,
      fonte: l.marketplace,
      chaveExterna: key,
      externalId: l.externalId,
      title: l.title,
      price: l.price,
      currency: l.currency,
      url: l.url,
      location: l.location,
      cidade: l.cidade ?? null,
      uf: l.uf ?? null,
      pesquisa: l.pesquisa ?? null,
      imageUrl: l.imageUrl,
      ...(l.allSearchIds.length
        ? { searchIds: FieldValue.arrayUnion(...l.allSearchIds) }
        : {}),
      ...(l.allPesquisas.length
        ? { pesquisas: FieldValue.arrayUnion(...l.allPesquisas) }
        : {}),
      lastSeen: now,
    };
    const snap = existing.get(key);

    if (!snap) {
      added.push(l);
      ops.push((batch) =>
        batch.set(col.doc(), {
          ...base,
          dataPublicacao: now,
          firstSeen: now,
          previousPrice: null,
          priceDropped: false,
        }),
      );
    } else {
      const old = snap.get("price");
      const dropped = typeof old === "number" && typeof l.price === "number" && l.price < old;
      if (dropped) priceDrops.push({ listing: l, previousPrice: old });
      ops.push((batch) =>
        batch.set(
          snap.ref,
          { ...base, ...(dropped ? { previousPrice: old, priceDropped: true } : {}) },
          { merge: true },
        ),
      );
    }
  }

  // 3) grava em lotes
  for (let i = 0; i < ops.length; i += WRITE_CHUNK) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + WRITE_CHUNK)) op(batch);
    await batch.commit();
  }
  return { added, priceDrops };
}
