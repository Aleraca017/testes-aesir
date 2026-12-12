/**
 * Corrige entidades HTML (&oacute; &atilde;...) já gravadas em notícias do Google News.
 *   node --env-file=../../.env.local scripts/fix-encoding.js           (só mostra, não grava)
 *   node --env-file=../../.env.local scripts/fix-encoding.js --apply   (grava)
 * Só mexe em titulo, resumo, Texto e fonte de documentos com origem=google_news. Idempotente.
 */
import { webmonitoramentoDb as db } from "../src/firebase.js";
import { NEWS_COLLECTION, ORIGEM } from "../src/storage.js";
import { decodeEntities } from "../src/googlenews.js";

const APPLY = process.argv.includes("--apply");
const FIELDS = ["titulo", "resumo", "Texto", "fonte"];
const snap = await db.collection(NEWS_COLLECTION).where("origem", "==", ORIGEM).get();
let changed = 0;

for (const d of snap.docs) {
  const patch = {};
  for (const f of FIELDS) {
    const v = d.get(f);
    if (typeof v !== "string" || !v.includes("&")) continue;
    const fixed = decodeEntities(decodeEntities(v));
    if (fixed !== v) patch[f] = fixed;
  }
  if (!Object.keys(patch).length) continue;
  changed++;
  console.log(`${d.id.slice(0, 8)} [${Object.keys(patch).join(", ")}]`, JSON.stringify((patch.titulo || patch.resumo || patch.Texto).slice(0, 90)));
  if (APPLY) await d.ref.update(patch);
}
console.log(`${snap.size} documento(s) verificados, ${changed} com entidades${APPLY ? " (corrigidos)" : " (use --apply para gravar)"}`);
process.exit(0);
