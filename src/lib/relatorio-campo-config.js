import { centraisDb } from "@/lib/firebase";
import { DEFAULT_RELATORIO_CAMPO_SCHEMA } from "@/constants/relatorio-campo-schema";

export const CONFIG_COLLECTION = "config_telecom";
export const CONFIG_DOC_ID = "relatorio_campo_schema";

export const CAMPO_TIPOS_VALIDOS = new Set([
  "checklist_buttons",
  "photo_only",
  "conditional_photo",
  "battery_interconnection",
  "textarea",
]);

function toSlugId(value, fallback) {
  const clean = String(value || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return clean || fallback;
}

/**
 * Valida e normaliza o schema configurável de fases e campos do relatório de campo.
 */
export function sanitizeRelatorioSchema(rawFases) {
  if (!Array.isArray(rawFases) || rawFases.length === 0) {
    return { ok: false, error: "Informe ao menos uma fase no relatório." };
  }

  const faseIds = new Set();
  const fases = [];

  for (let i = 0; i < rawFases.length; i++) {
    const rawFase = rawFases[i];
    if (!rawFase || typeof rawFase !== "object") {
      return { ok: false, error: `Fase #${i + 1} inválida.` };
    }

    const titulo = String(rawFase.titulo || "").trim();
    if (!titulo) {
      return { ok: false, error: `Informe o título da fase #${i + 1}.` };
    }

    let faseId = toSlugId(rawFase.id || titulo, `fase_${i + 1}`);
    if (faseIds.has(faseId)) {
      faseId = `${faseId}_${i + 1}`;
    }
    faseIds.add(faseId);

    const rawCampos = Array.isArray(rawFase.campos) ? rawFase.campos : [];
    if (rawCampos.length === 0) {
      return {
        ok: false,
        error: `A fase "${titulo}" precisa ter pelo menos um campo.`,
      };
    }

    const campoIds = new Set();
    const campos = [];

    for (let j = 0; j < rawCampos.length; j++) {
      const rawCampo = rawCampos[j];
      if (!rawCampo || typeof rawCampo !== "object") {
        return {
          ok: false,
          error: `Campo #${j + 1} inválido na fase "${titulo}".`,
        };
      }

      const tipo = String(rawCampo.tipo || "").trim();
      if (!CAMPO_TIPOS_VALIDOS.has(tipo)) {
        return {
          ok: false,
          error: `Tipo de campo inválido ("${tipo}") na fase "${titulo}".`,
        };
      }

      const label = String(rawCampo.label || "").trim();
      if (!label) {
        return {
          ok: false,
          error: `Informe o rótulo do campo #${j + 1} na fase "${titulo}".`,
        };
      }

      let campoId = toSlugId(rawCampo.id || label, `campo_${j + 1}`);
      if (campoIds.has(campoId)) {
        campoId = `${campoId}_${j + 1}`;
      }
      campoIds.add(campoId);

      const campo = {
        id: campoId,
        tipo,
        label,
        descricao: String(rawCampo.descricao || "").trim(),
        obrigatorio: Boolean(rawCampo.obrigatorio),
      };

      if (tipo === "checklist_buttons") {
        const opcoes = Array.isArray(rawCampo.opcoes)
          ? Array.from(
              new Set(
                rawCampo.opcoes
                  .map((op) => String(op || "").trim())
                  .filter(Boolean)
              )
            )
          : [];
        if (opcoes.length === 0) {
          return {
            ok: false,
            error: `O checklist "${label}" precisa de ao menos uma opção.`,
          };
        }
        campo.opcoes = opcoes;
      } else if (tipo === "conditional_photo") {
        campo.fotoObrigatoriaMesmoSeNao = Boolean(
          rawCampo.fotoObrigatoriaMesmoSeNao
        );
      } else if (tipo === "battery_interconnection") {
        campo.fotoObrigatoriaMesmoSeNao = Boolean(
          rawCampo.fotoObrigatoriaMesmoSeNao
        );
        campo.videoObrigatorioSeSim = Boolean(rawCampo.videoObrigatorioSeSim);
      }

      campos.push(campo);
    }

    fases.push({
      id: faseId,
      ordem: i + 1,
      titulo,
      subtitulo: String(rawFase.subtitulo || "").trim(),
      campos,
    });
  }

  return { ok: true, fases };
}

/**
 * Carrega o schema ativo do Firestore ('centrais/config_telecom/relatorio_campo_schema')
 * com fallback silencioso para DEFAULT_RELATORIO_CAMPO_SCHEMA.
 */
export async function loadActiveRelatorioSchema() {
  if (!centraisDb) {
    return {
      fases: DEFAULT_RELATORIO_CAMPO_SCHEMA,
      isDefault: true,
      atualizadoEm: null,
      atualizadoPor: null,
    };
  }

  try {
    const cfgSnap = await centraisDb
      .collection(CONFIG_COLLECTION)
      .doc(CONFIG_DOC_ID)
      .get();

    if (cfgSnap.exists) {
      const cfg = cfgSnap.data() || {};
      if (Array.isArray(cfg.fases) && cfg.fases.length > 0) {
        const atualizadoEm =
          typeof cfg.atualizadoEm?.toDate === "function"
            ? cfg.atualizadoEm.toDate().toISOString()
            : typeof cfg.atualizadoEm === "string"
            ? cfg.atualizadoEm
            : null;
        return {
          fases: cfg.fases,
          isDefault: false,
          atualizadoEm,
          atualizadoPor: cfg.atualizadoPor || null,
        };
      }
    }
  } catch {
    // Fallback silencioso para o schema padrão
  }

  return {
    fases: DEFAULT_RELATORIO_CAMPO_SCHEMA,
    isDefault: true,
    atualizadoEm: null,
    atualizadoPor: null,
  };
}
