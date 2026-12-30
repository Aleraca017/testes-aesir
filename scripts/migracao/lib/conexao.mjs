// Conexões das migrações: origem (inteligencia-odeen, somente leitura) e destino (AESIR).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

export const RAIZ = fileURLToPath(new URL("../../../", import.meta.url));

export function conectar() {
  process.loadEnvFile(resolve(RAIZ, ".env.local"));

  const caminhoLegado =
    process.env.LEGADO_SA_PATH ||
    resolve(RAIZ, "../inteligencia-odeen/plantao-app/src/secrets/firebase-admin.json");
  const chaveLegado = JSON.parse(readFileSync(caminhoLegado, "utf8"));

  const projetoDestino = process.env.FIREBASE_PROJECT_ID;
  const bancoDestino =
    String(process.env.FIREBASE_DATABASE_ID || "").replace(/^["']|["']$/g, "") || "(default)";

  if (chaveLegado.project_id === projetoDestino) {
    throw new Error("Origem e destino apontam para o mesmo projeto Firebase.");
  }

  const appLegado = initializeApp({ credential: cert(chaveLegado) }, "legado");
  const appDestino = initializeApp(
    {
      credential: cert({
        projectId: projetoDestino,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      }),
    },
    "destino"
  );

  return {
    appLegado,
    appDestino,
    legado: getFirestore(appLegado),
    legadoInterno: getFirestore(appLegado, "interno"),
    destino: getFirestore(appDestino, bancoDestino),
    nomeOrigem: `${chaveLegado.project_id} / (default)`,
    nomeDestino: `${projetoDestino} / ${bancoDestino}`,
  };
}
