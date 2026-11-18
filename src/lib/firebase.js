import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, FieldValue, GeoPoint } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

let app = getApps()[0] ?? null;

if (!app) {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (
    projectId &&
    clientEmail &&
    privateKey &&
    projectId !== "seu_project_id" &&
    !privateKey.includes("SUA_CHAVE_PRIVADA_AQUI")
  ) {
    app = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
    });
  }
}

const databaseId = process.env.FIREBASE_DATABASE_ID;

const adminAuth = app ? getAuth(app) : null;
// Conecta ao banco Firestore com id 'interno'
const adminDb = app ? getFirestore(app, databaseId) : null;
// Conecta ao banco Firestore com id 'centrais'
const centraisDb = app ? getFirestore(app, "centrais") : null;
const adminStorage = app ? getStorage(app) : null;

export { app, adminAuth, adminDb, centraisDb, adminStorage, Timestamp, FieldValue, GeoPoint };
