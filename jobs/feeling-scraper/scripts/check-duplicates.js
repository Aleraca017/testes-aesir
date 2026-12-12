/**
 * Auditoria SOMENTE LEITURA: notícias do Google News duplicadas em `webmonitoramento`.
 *   npm run check-dups
 */
import { webmonitoramentoDb as db } from "../src/firebase.js";
import { NEWS_COLLECTION, ORIGEM } from "../src/storage.js";

const snap = await db.collection(NEWS_COLLECTION).where("origem", "==", ORIGEM).select("chaveExterna", "clienteId").get();
console.log(`${snap.size} documento(s) com origem=${ORIGEM} em ${NEWS_COLLECTION}`);

const byKey = new Map();
let semChave = 0;
for (const d of snap.docs) {
  const k = d.get("chaveExterna");
  if (!k) { semChave++; continue; }
  if (!byKey.has(k)) byKey.set(k, []);
  byKey.get(k).push(d.id);
}
const dups = [...byKey.entries()].filter(([, ids]) => ids.length > 1);
console.log(`sem chaveExterna: ${semChave}\nchaveExterna duplicada: ${dups.length}`);
for (const [k, ids] of dups.slice(0, 20)) console.log("  ", k, "->", ids.join(", "));
process.exit(dups.length || semChave ? 2 : 0);
