import "server-only";
import { adminDb } from "@/lib/firebase";

function toNonNegativeNumber(val) {
  return typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : 0;
}

/**
 * Lista todos os tipos de acionamento e parâmetros financeiros da coleção 'valores',
 * ordenados alfabeticamente pelo campo 'tipo'.
 */
export async function listValoresAcionamentos() {
  if (!adminDb) {
    throw new Error("ADMIN_DB_UNAVAILABLE");
  }

  const snap = await adminDb.collection("valores").get();
  const valores = [];

  snap.forEach((doc) => {
    const data = doc.data() || {};
    valores.push({
      id: doc.id,
      tipo: typeof data.tipo === "string" ? data.tipo : "",
      valorFixo: toNonNegativeNumber(data.valorFixo),
      franquiaHoras: toNonNegativeNumber(data.franquiaHoras),
      franquiaKm: toNonNegativeNumber(data.franquiaKm),
      valorHoraAdicional: toNonNegativeNumber(data.valorHoraAdicional),
      valorKmAdicional: toNonNegativeNumber(data.valorKmAdicional),
      criadoEm: data.criadoEm?.toDate
        ? data.criadoEm.toDate().toISOString()
        : null,
      atualizadoEm: data.atualizadoEm?.toDate
        ? data.atualizadoEm.toDate().toISOString()
        : null,
    });
  });

  valores.sort((a, b) => a.tipo.localeCompare(b.tipo, "pt-BR"));
  return valores;
}
