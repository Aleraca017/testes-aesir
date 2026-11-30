import { initializeApp, getApps, cert, applicationDefault } from "firebase-admin/app";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";

/**
 * Mesma convenção de src/lib/firebase.js (FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY /
 * DATABASE_ID), então o job usa o mesmo banco do app com as mesmas variáveis.
 * No Cloud Run, sem FIREBASE_PRIVATE_KEY, cai nas credenciais da service account do Job (ADC).
 */
function normalizeEnv(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^["']|["']$/g, "");
}

function init() {
  if (getApps()[0]) return getApps()[0];
  const projectId = normalizeEnv(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = normalizeEnv(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = normalizeEnv(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    return initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), projectId });
  }
  return initializeApp({
    credential: applicationDefault(),
    ...(projectId ? { projectId } : {}),
  });
}

const app = init();
const databaseId = normalizeEnv(process.env.FIREBASE_DATABASE_ID) || "(default)";
// Banco padrão do app: coleção 'clientes' (webmonitoramento.config.marketplace)
const db = getFirestore(app, databaseId);
// Banco 'webmonitoramento': resultados (webmonitoramento_marketplace)
const webmonitoramentoDb = getFirestore(app, "webmonitoramento");

export { db, webmonitoramentoDb, Timestamp, FieldValue };
