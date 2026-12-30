import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase";
import { getCurrentAccess, requireApiSession } from "@/lib/authorize";
import { canAccessRoute } from "@/lib/access";
import { USUARIOS_INTERNOS_COLLECTION } from "@/lib/usuarios-collections";
import {
  filterOrganogramasByMemberUid,
  organogramaContainsMember,
  sanitizeMembros,
  sanitizeNiveis,
} from "@/lib/meu-time";

const ORGANOGRAMAS_COLLECTION = "organogramas";

function isInternalActiveUser(authUser, fsData = {}) {
  if (!authUser || authUser.disabled) return false;

  const claimRole = authUser.customClaims?.role;
  if (claimRole === "cliente" || claimRole === "prestador") return false;
  if (fsData.ativo === false) return false;
  if (fsData.role === "cliente" || fsData.role === "prestador") return false;
  if (fsData.tipoUsuario && fsData.tipoUsuario !== "interno") return false;
  if (typeof fsData.clienteId === "string" && fsData.clienteId.trim()) {
    return false;
  }

  return true;
}

async function fetchUsersDetailsByUids(uids = []) {
  const uniqueUids = Array.from(
    new Set(
      uids
        .map((u) => (typeof u === "string" ? u.trim() : ""))
        .filter(Boolean)
    )
  );
  if (uniqueUids.length === 0) {
    return {
      internalMap: new Map(),
      internalUidsSet: new Set(),
      diretoriasMap: new Map(),
      uensCatalogo: [],
    };
  }

  const [diretoriasSnap, uensSnap] = await Promise.all([
    adminDb.collection("diretorias").select("nome").get(),
    adminDb.collection("uens").select("nome", "diretoriaId", "diretoriaID").get(),
  ]);

  const diretoriasMap = new Map();
  diretoriasSnap.forEach((doc) => {
    const nome = doc.data()?.nome;
    if (typeof nome === "string" && nome.trim()) {
      diretoriasMap.set(doc.id, nome.trim());
    }
  });

  const uensCatalogo = [];
  uensSnap.forEach((doc) => {
    const data = doc.data() || {};
    const nome = typeof data.nome === "string" ? data.nome.trim() : "";
    const dirId =
      typeof (data.diretoriaId || data.diretoriaID) === "string"
        ? (data.diretoriaId || data.diretoriaID).trim()
        : "";
    const dirNome = (dirId && diretoriasMap.get(dirId)) || null;
    if (nome) {
      uensCatalogo.push({ id: doc.id, nome, diretoriaNome: dirNome });
    }
  });

  // Busca em lotes para economizar leituras do Firestore e chamadas ao Auth
  const fsMap = new Map();
  const authMap = new Map();
  const chunkSize = 100;

  for (let i = 0; i < uniqueUids.length; i += chunkSize) {
    const chunk = uniqueUids.slice(i, i + chunkSize);
    const docRefs = chunk.map((uid) =>
      adminDb.collection(USUARIOS_INTERNOS_COLLECTION).doc(uid)
    );
    const identifiers = chunk.map((uid) => ({ uid }));

    const [fsSnaps, authRes] = await Promise.all([
      adminDb.getAll(...docRefs),
      adminAuth.getUsers(identifiers),
    ]);

    fsSnaps.forEach((snap) => {
      if (snap.exists) {
        fsMap.set(snap.id, snap.data() || {});
      }
    });

    (authRes?.users || []).forEach((u) => {
      authMap.set(u.uid, u);
    });
  }

  const internalMap = new Map();
  const internalUidsSet = new Set();

  for (const uid of uniqueUids) {
    const authUser = authMap.get(uid);
    const fsData = fsMap.get(uid) || {};
    if (!isInternalActiveUser(authUser, fsData)) continue;

    const nome =
      (typeof fsData.nome === "string" && fsData.nome.trim()) ||
      (typeof authUser.displayName === "string" &&
        authUser.displayName.trim()) ||
      (typeof authUser.email === "string" && authUser.email.split("@")[0]) ||
      "Colaborador";

    internalMap.set(uid, {
      uid,
      nome,
      email:
        (typeof fsData.email === "string" && fsData.email.trim()) ||
        authUser.email ||
        "",
      cargo: typeof fsData.cargo === "string" ? fsData.cargo.trim() : "",
      avatarUrl:
        (typeof fsData.avatarUrl === "string" && fsData.avatarUrl.trim()) ||
        authUser.photoURL ||
        "",
    });
    internalUidsSet.add(uid);
  }

  return { internalMap, internalUidsSet, diretoriasMap, uensCatalogo };
}

// GET /api/time -> Lista os organogramas de time para visualização em árvore (React Flow)
export async function GET(request) {
  try {
    const sessionAuth = await requireApiSession(request);
    if (!sessionAuth.ok) return sessionAuth.response;

    if (!adminDb || !adminAuth) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const currentUserUid =
      typeof sessionAuth.session?.uid === "string"
        ? sessionAuth.session.uid.trim()
        : "";

    const [organogramasSnap, access] = await Promise.all([
      adminDb.collection(ORGANOGRAMAS_COLLECTION).get(),
      getCurrentAccess(),
    ]);

    const rawOrganogramas = [];
    const allMemberUids = [];

    organogramasSnap.forEach((doc) => {
      const data = doc.data() || {};
      const rawMembros = Array.isArray(data.membros) ? data.membros : [];

      // Cada usuário visualiza apenas os organogramas em que está inserido
      if (!organogramaContainsMember({ membros: rawMembros }, currentUserUid)) {
        return;
      }

      const niveis = sanitizeNiveis(data.niveis);
      for (const m of rawMembros) {
        if (typeof m?.uid === "string" && m.uid.trim()) {
          allMemberUids.push(m.uid.trim());
        }
      }
      rawOrganogramas.push({
        id: doc.id,
        nome: typeof data.nome === "string" ? data.nome.trim() : "Organograma",
        descricao:
          typeof data.descricao === "string" ? data.descricao.trim() : "",
        diretoriaId:
          typeof data.diretoriaId === "string" && data.diretoriaId.trim()
            ? data.diretoriaId.trim()
            : null,
        diretoriaNome:
          typeof data.diretoriaNome === "string" && data.diretoriaNome.trim()
            ? data.diretoriaNome.trim()
            : null,
        niveis,
        rawMembros,
        atualizadoEm: data.atualizadoEm?.toDate
          ? data.atualizadoEm.toDate().toISOString()
          : null,
      });
    });

    const { internalMap, internalUidsSet, diretoriasMap, uensCatalogo } =
      await fetchUsersDetailsByUids(allMemberUids);

    const sanitizedOrganogramas = rawOrganogramas
      .map((org) => {
        // Usa estritamente a diretoria e UEN configuradas para o membro no time (sem fallback para o cadastro do usuário)
        const sanitized = sanitizeMembros(
          org.rawMembros,
          org.niveis,
          internalUidsSet,
          null,
          uensCatalogo
        );
        const membros = sanitized.map((m) => {
          const u = internalMap.get(m.uid);
          const diretorias = Array.isArray(m.diretorias) ? m.diretorias : [];
          const uens = Array.isArray(m.uens) ? m.uens : [];
          return {
            uid: m.uid,
            nivelId: m.nivelId,
            ordem: m.ordem,
            superiorUid: m.superiorUid,
            diretorias,
            uens,
            alterEgo: m.alterEgo || null,
            nome: u?.nome || "Colaborador",
            email: u?.email || "",
            cargo: u?.cargo || "",
            avatarUrl: u?.avatarUrl || "",
            uenNome: uens[0] || null,
            diretoriaNome: diretorias[0] || null,
          };
        });

        return {
          id: org.id,
          nome: org.nome,
          descricao: org.descricao,
          diretoriaId: org.diretoriaId,
          diretoriaNome:
            (org.diretoriaId && diretoriasMap?.get(org.diretoriaId)) ||
            org.diretoriaNome ||
            null,
          niveis: org.niveis,
          membros,
          atualizadoEm: org.atualizadoEm,
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    const organogramas = filterOrganogramasByMemberUid(
      sanitizedOrganogramas,
      currentUserUid
    );

    return NextResponse.json({
      currentUserUid,
      podeOrganizar: canAccessRoute(access, "gerencia-meu-time"),
      organogramas,
    });
  } catch (error) {
    console.error("[TIME_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os organogramas do time.",
      },
      { status: 500 }
    );
  }
}
