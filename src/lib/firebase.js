import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, FieldValue, GeoPoint } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

let app = getApps()[0] ?? null;

function normalizeEnv(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^["']|["']$/g, "");
}

if (!app) {
  const projectId = normalizeEnv(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = normalizeEnv(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = normalizeEnv(process.env.FIREBASE_PRIVATE_KEY).replace(
    /\\n/g,
    "\n"
  );

  if (
    projectId &&
    clientEmail &&
    privateKey &&
    projectId !== "seu_project_id" &&
    !privateKey.includes("SUA_CHAVE_PRIVADA_AQUI")
  ) {
    try {
      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
        storageBucket: normalizeEnv(process.env.FIREBASE_STORAGE_BUCKET),
      });
    } catch (error) {
      console.error("[FIREBASE] Falha ao inicializar Firebase Admin:", error?.message);
    }
  }
}

const databaseId = normalizeEnv(process.env.FIREBASE_DATABASE_ID) || "(default)";

const adminAuth = app ? getAuth(app) : null;
// Conecta ao banco Firestore com id 'interno'
const adminDb = app ? getFirestore(app, databaseId) : null;
// Conecta ao banco Firestore com id 'centrais'
const centraisDb = app ? getFirestore(app, "centrais") : null;
// Conecta ao banco Firestore com id 'webmonitoramento'
const webmonitoramentoDb = app ? getFirestore(app, "webmonitoramento") : null;
const adminStorage = app ? getStorage(app) : null;

export {
  app,
  adminAuth,
  adminDb,
  centraisDb,
  webmonitoramentoDb,
  adminStorage,
  Timestamp,
  FieldValue,
  GeoPoint,
};
