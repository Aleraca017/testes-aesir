/**
 * Auditoria SOMENTE LEITURA: procura posts do Instagram duplicados em webmonitoramento_redesSociais.
 *   npm run check-dups
 * Duplicata = mais de um documento com a mesma chaveExterna, ou mesmo cliente + mesmo código de post.
 */
import { webmonitoramentoDb as db } from "../src/firebase.js";
import { POSTS_COLLECTION } from "../src/storage.js";

const snap = await db.collection(POSTS_COLLECTION).where("fonte", "==", "instagram").get();
console.log(`${snap.size} documento(s) de instagram em ${POSTS_COLLECTION}`);

const byKey = new Map();
const byClienteCode = new Map();
let semChave = 0;

for (const d of snap.docs) {
  const x = d.data();
  if (!x.chaveExterna) semChave++;
  for (const [map, key] of [
    [byKey, x.chaveExterna],
    [byClienteCode, `${x.clienteId}|${x.externalId}`],
  ]) {
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(d.id);
  }
}

const dups = (m) => [...m.entries()].filter(([, ids]) => ids.length > 1);
const d1 = dups(byKey);
const d2 = dups(byClienteCode);

console.log(`sem chaveExterna: ${semChave}`);
console.log(`chaveExterna duplicada: ${d1.length}`);
console.log(`cliente+código duplicado: ${d2.length}`);
for (const [k, ids] of d1.slice(0, 20)) console.log("  ", k, "->", ids.join(", "));
process.exit(d1.length || d2.length || semChave ? 2 : 0);
