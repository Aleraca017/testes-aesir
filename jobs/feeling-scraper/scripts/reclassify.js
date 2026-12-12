/**
 * Reclassifica o sentimento (Gemini) de notícias do Google News já gravadas, com o prompt atual.
 *   node --env-file=../../.env.local scripts/reclassify.js           (só mostra, não grava)
 *   node --env-file=../../.env.local scripts/reclassify.js --apply   (grava)
 * Só toca documentos origem=google_news com sentimentoOrigem="gemini" e sem edição manual
 * (sentimentoEditado), então nunca sobrescreve o que uma pessoa corrigiu.
 */
import { webmonitoramentoDb as db } from "../src/firebase.js";
import { NEWS_COLLECTION, ORIGEM } from "../src/storage.js";
import { classificarSentimento } from "../src/gemini.js";

const APPLY = process.argv.includes("--apply");
const snap = await db.collection(NEWS_COLLECTION).where("origem", "==", ORIGEM).get();
let verificados = 0;
let mudaram = 0;

for (const d of snap.docs) {
  const x = d.data();
  if (x.sentimentoOrigem !== "gemini" || x.sentimentoEditado) continue;
  const s = await classificarSentimento({ titulo: x.titulo, texto: x.Texto, classificacao: x.classificacao, expressao: x.pesquisa });
  if (!s) { console.log("  (não classificou)", x.titulo.slice(0, 70)); continue; }
  verificados++;
  const mudou = s.sentimento !== x.sentimento;
  if (mudou) mudaram++;
  console.log(`${(x.sentimento || "-").padEnd(8)} -> ${s.sentimento.padEnd(8)} ${mudou ? "*" : " "} ${x.titulo.slice(0, 70)}`);
  if (APPLY && (mudou || s.motivo !== x.sentimentoMotivo)) {
    await d.ref.update({ sentimento: s.sentimento, sentimentoMotivo: s.motivo });
  }
}
console.log(`${verificados} reclassificado(s), ${mudaram} com sentimento diferente${APPLY ? " (gravado)" : " (use --apply para gravar)"}`);
process.exit(0);
