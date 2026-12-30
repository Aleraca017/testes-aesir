import "server-only";
import { adminDb } from "@/lib/firebase";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";

const TIPOS_VALIDOS = new Set(["base", "migracao", "reset_config"]);
const TIPOS_ALTERACAO_VALIDOS = new Set(["add", "alt", "cancel"]);

function normalizeIsoDate(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") {
    return value.toDate().toISOString();
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

function parseSemverParts(versaoStr) {
  const parts = String(versaoStr || "0.0.0")
    .replace(/[^0-9.]/g, "")
    .split(".")
    .map((part) => parseInt(part, 10) || 0);

  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function compareSemverDesc(aStr, bStr) {
  const [aMaj, aMin, aPatch] = parseSemverParts(aStr);
  const [bMaj, bMin, bPatch] = parseSemverParts(bStr);
  if (bMaj !== aMaj) return bMaj - aMaj;
  if (bMin !== aMin) return bMin - aMin;
  return bPatch - aPatch;
}

function sanitizeAlteracoes(alteracoes) {
  if (!Array.isArray(alteracoes)) return [];

  return alteracoes
    .map((item) => {
      const descricao =
        typeof item?.descricao === "string" ? item.descricao.trim() : "";
      const pagina =
        typeof item?.pagina === "string" && item.pagina.trim()
          ? item.pagina.trim()
          : "Geral";
      const tipo = TIPOS_ALTERACAO_VALIDOS.has(item?.tipo)
        ? item.tipo
        : "alt";

      return {
        descricao,
        pagina,
        tipo,
      };
    })
    .filter((item) => item.descricao.length > 0);
}

/**
 * Resolve os grupos de acesso (ID -> nome) vinculados ao usuário logado
 * sem expor IDs ou dados sensíveis ao frontend.
 */
async function resolveUserAccessGroups(uid, role) {
  const userGroupMap = new Map();

  const [userSnap, memberGroupsSnap] = await Promise.all([
    getUsuarioDocSnapshot(uid, { role }),
    adminDb
      .collection("grupos_acesso")
      .where("membros", "array-contains", uid)
      .select("nome", "tipo")
      .get(),
  ]);

  memberGroupsSnap.forEach((doc) => {
    const data = doc.data() || {};
    if (data.tipo === "cliente") return;
    const nome =
      typeof data.nome === "string" && data.nome.trim()
        ? data.nome.trim()
        : "Grupo de Acesso";
    userGroupMap.set(doc.id, nome);
  });

  // Fallback defensivo caso o usuário possua grupoAcessoId ou gruposAcessoIds ainda não sincronizado em membros
  const userData = userSnap?.exists ? userSnap.data() || {} : {};
  const candidateIds = new Set();

  if (typeof userData.grupoAcessoId === "string" && userData.grupoAcessoId.trim()) {
    candidateIds.add(userData.grupoAcessoId.trim());
  }
  if (Array.isArray(userData.gruposAcessoIds)) {
    for (const rawId of userData.gruposAcessoIds) {
      if (typeof rawId === "string" && rawId.trim()) {
        candidateIds.add(rawId.trim());
      }
    }
  }

  const missingIds = Array.from(candidateIds).filter(
    (id) => !userGroupMap.has(id)
  );

  if (missingIds.length > 0) {
    const missingSnaps = await adminDb.getAll(
      ...missingIds.map((id) => adminDb.collection("grupos_acesso").doc(id))
    );

    missingSnaps.forEach((snap) => {
      if (!snap.exists) return;
      const data = snap.data() || {};
      if (data.tipo === "cliente") return;

      // Mantém coerência com access.js: se houver lista explícita de membros, o UID precisa estar nela
      if (Array.isArray(data.membros) && !data.membros.includes(uid)) {
        return;
      }

      const nome =
        typeof data.nome === "string" && data.nome.trim()
          ? data.nome.trim()
          : "Grupo de Acesso";
      userGroupMap.set(snap.id, nome);
    });
  }

  return userGroupMap;
}

/**
 * Carrega a versão atual do sistema e o histórico de atualizações (changelogs)
 * filtrado estritamente para os grupos do usuário logado (e comunicados globais "todos").
 */
export async function getSobreSistemaData(session) {
  if (!session?.uid || !adminDb) {
    return null;
  }

  const [userGroupMap, changelogsSnap] = await Promise.all([
    resolveUserAccessGroups(session.uid, session.role),
    adminDb
      .collection("changelogs")
      .select(
        "titulo",
        "versao",
        "versaoNumero",
        "tipoIncremento",
        "tipo",
        "autorNome",
        "publicoAlvo",
        "alteracoes",
        "dataCriacao",
        "criadoEm"
      )
      .get(),
  ]);

  const changelogs = [];

  changelogsSnap.forEach((doc) => {
    const data = doc.data() || {};
    const publico = Array.isArray(data.publicoAlvo)
      ? data.publicoAlvo
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
      : ["todos"];

    const isParaTodos = publico.includes("todos");
    const gruposDestinatarios = [];

    for (const groupId of publico) {
      const groupName = userGroupMap.get(groupId);
      if (groupName && !gruposDestinatarios.includes(groupName)) {
        gruposDestinatarios.push(groupName);
      }
    }

    if (!isParaTodos && gruposDestinatarios.length === 0) {
      return;
    }

    const alteracoes = sanitizeAlteracoes(data.alteracoes);
    const dataCriacao =
      normalizeIsoDate(data.dataCriacao) || normalizeIsoDate(data.criadoEm);

    changelogs.push({
      titulo:
        typeof data.titulo === "string" && data.titulo.trim()
          ? data.titulo.trim()
          : "Atualização do Sistema",
      versao:
        typeof data.versao === "string" && data.versao.trim()
          ? data.versao.trim()
          : "1.0.0",
      versaoNumero:
        typeof data.versaoNumero === "number" ? data.versaoNumero : 0,
      tipoIncremento:
        typeof data.tipoIncremento === "string"
          ? data.tipoIncremento
          : "simples_correcao",
      tipo: TIPOS_VALIDOS.has(data.tipo) ? data.tipo : "base",
      autorNome:
        typeof data.autorNome === "string" && data.autorNome.trim()
          ? data.autorNome.trim()
          : "Equipe do Sistema",
      escopo: isParaTodos ? "todos" : "grupo",
      gruposDestinatarios: isParaTodos
        ? ["Todos os Grupos"]
        : gruposDestinatarios,
      alteracoes,
      dataCriacao,
    });
  });

  // Ordena do mais recente para o mais antigo por data de criação (com desempate por versão)
  changelogs.sort((a, b) => {
    const timeA = a.dataCriacao ? new Date(a.dataCriacao).getTime() : 0;
    const timeB = b.dataCriacao ? new Date(b.dataCriacao).getTime() : 0;
    if (timeB !== timeA) return timeB - timeA;
    if (b.versaoNumero !== a.versaoNumero) return b.versaoNumero - a.versaoNumero;
    return compareSemverDesc(a.versao, b.versao);
  });

  const latest = changelogs[0] || null;
  const sanitizados = changelogs.map(
    ({ versaoNumero: _omitVersaoNumero, ...rest }) => rest
  );

  return {
    versaoAtual: latest ? latest.versao : "1.0.0",
    hasChangelogs: sanitizados.length > 0,
    ultimaAtualizacao: latest ? latest.dataCriacao : null,
    ultimoTitulo: latest ? latest.titulo : null,
    ultimoTipo: latest ? latest.tipo : null,
    gruposUsuario: Array.from(userGroupMap.values()).sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    ),
    totalAtualizacoes: sanitizados.length,
    changelogs: sanitizados,
  };
}
