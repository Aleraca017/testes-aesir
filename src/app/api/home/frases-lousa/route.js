import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getUsuarioDocSnapshot } from "@/lib/usuarios-collections";
import { isSameOrigin } from "@/lib/security";
import { FRASE_MAX, FRASE_MIN, normalizarFrase } from "@/lib/frases-lousa";

const COLECAO = "frases_lousa";
const PERMISSAO_APROVAR = "aprovar_frases_lousa";
const LIMITE_LOUSA = 12;
const LIMITE_FILA = 50;

const responder = (body, status = 200) => NextResponse.json(body, { status });
const falha = (status, code, error) => responder({ code, error }, status);

const texto = (valor) =>
  typeof valor === "string" && valor.trim() ? valor.trim() : null;

const idValido = (id) =>
  typeof id === "string" && id.length > 0 && id.length <= 128 && !id.includes("/");

// Só o que a tela exibe: e-mails, uids e ids de UEN/diretoria não saem do servidor
function serializar(doc) {
  const dados = doc.data() || {};
  return {
    id: doc.id,
    frase: dados.frase || "",
    autor: dados.usuarioCriadorNome || "Colaborador",
    uen: dados.uenNome || "",
    diretoria: dados.diretoriaNome || "",
    criadoEm: dados.criadoEm?.toDate?.().toISOString() ?? null,
  };
}

async function buscarUsuario(access) {
  const snap = await getUsuarioDocSnapshot(access.uid, { role: access.role });
  const dados = snap?.exists ? snap.data() || {} : {};
  return {
    nome: texto(dados.nome) || access.email.split("@")[0] || "Colaborador",
    uenId: texto(dados.uenId),
    uenNome: texto(dados.uenNome),
    diretoriaId: texto(dados.diretoriaId),
    diretoriaNome: texto(dados.diretoriaNome),
  };
}

// Aprovadas mais recentes, sem as excluídas. A exclusão é filtrada aqui para não exigir
// índice composto; como retiradas são raras, quase sempre basta a primeira página.
async function buscarPublicadas(colecao) {
  // Filtro e ordenação no mesmo campo: ignora as pendentes (aprovadoEm nulo)
  const consulta = colecao
    .where("aprovadoEm", ">", Timestamp.fromMillis(0))
    .orderBy("aprovadoEm", "desc")
    .limit(LIMITE_LOUSA);

  const publicadas = [];
  let pagina = await consulta.get();

  for (;;) {
    publicadas.push(...pagina.docs.filter((doc) => doc.data()?.excluido !== true));
    if (publicadas.length >= LIMITE_LOUSA || pagina.size < LIMITE_LOUSA) break;
    pagina = await consulta.startAfter(pagina.docs[pagina.size - 1]).get();
  }

  return publicadas.slice(0, LIMITE_LOUSA);
}

// GET /api/home/frases-lousa          -> frases aprovadas mais recentes
// GET /api/home/frases-lousa?fila=1   -> frases aguardando aprovação (só aprovadores)
export async function GET(request) {
  const auth = await authorize({ request });
  if (!auth.ok) return auth.response;
  if (!adminDb) return falha(503, "SERVER_ERROR", "Banco de dados indisponível.");

  const { access } = auth;
  const podeAprovar = hasPermission(access, PERMISSAO_APROVAR, { strict: true });
  const pedirFila = new URL(request.url).searchParams.get("fila") === "1";

  if (pedirFila && !podeAprovar) {
    return falha(403, "FORBIDDEN", "Você não tem permissão para aprovar frases.");
  }

  try {
    const colecao = adminDb.collection(COLECAO);
    const aguardando = colecao.where("aprovado", "==", false).where("excluido", "==", false);

    if (pedirFila) {
      const snap = await aguardando.limit(LIMITE_FILA).get();
      const frases = snap.docs
        .map(serializar)
        .sort((a, b) => (a.criadoEm || "").localeCompare(b.criadoEm || ""));
      return responder({ frases });
    }

    const [publicadas, minhas, fila] = await Promise.all([
      buscarPublicadas(colecao),
      aguardando.where("usuarioCriadorId", "==", access.uid).count().get(),
      podeAprovar ? aguardando.count().get() : null,
    ]);

    return responder({
      frases: publicadas.map(serializar),
      minhasPendentes: minhas.data().count,
      podeAprovar,
      totalPendentes: fila ? fila.data().count : 0,
    });
  } catch (error) {
    console.error("[FRASES_LOUSA_GET]", error?.code || error?.message);
    return falha(500, "SERVER_ERROR", "Não foi possível carregar a lousa.");
  }
}

// POST /api/home/frases-lousa { frase } -> qualquer usuário logado; nasce sem aprovação
export async function POST(request) {
  if (!isSameOrigin(request)) return falha(403, "FORBIDDEN", "Origem não permitida.");

  const auth = await authorize({ request });
  if (!auth.ok) return auth.response;
  if (!adminDb) return falha(503, "SERVER_ERROR", "Banco de dados indisponível.");

  const { access } = auth;
  const body = await request.json().catch(() => null);
  const frase = normalizarFrase(body?.frase);

  if (frase.length < FRASE_MIN || frase.length > FRASE_MAX) {
    return falha(
      400,
      "INVALID_INPUT",
      `A frase precisa ter entre ${FRASE_MIN} e ${FRASE_MAX} caracteres.`
    );
  }

  try {
    const usuario = await buscarUsuario(access);
    await adminDb.collection(COLECAO).add({
      frase,
      usuarioCriadorId: access.uid,
      usuarioCriadorNome: usuario.nome,
      usuarioCriadorEmail: access.email,
      criadoEm: Timestamp.now(),
      aprovado: false,
      aprovadoPorId: null,
      aprovadoPorNome: null,
      aprovadoPorEmail: null,
      aprovadoEm: null,
      excluido: false,
      excluidoPorId: null,
      excluidoPorNome: null,
      excluidoEm: null,
      uenNome: usuario.uenNome,
      uenId: usuario.uenId,
      diretoriaNome: usuario.diretoriaNome,
      diretoriaId: usuario.diretoriaId,
    });

    return responder({ ok: true }, 201);
  } catch (error) {
    console.error("[FRASES_LOUSA_POST]", error?.code || error?.message);
    return falha(500, "SERVER_ERROR", "Não foi possível salvar a frase.");
  }
}

// Aprovação e exclusão: só aprovadores, nunca sobre frase já excluída, dentro de uma transação
async function moderar(request, lerId, evento, aplicar) {
  if (!isSameOrigin(request)) return falha(403, "FORBIDDEN", "Origem não permitida.");

  const auth = await authorize({ acao: PERMISSAO_APROVAR, strict: true, request });
  if (!auth.ok) return auth.response;
  if (!adminDb) return falha(503, "SERVER_ERROR", "Banco de dados indisponível.");

  const fraseId = await lerId();
  if (!idValido(fraseId)) return falha(400, "INVALID_INPUT", "Frase inválida.");

  const { access } = auth;

  try {
    const ref = adminDb.collection(COLECAO).doc(fraseId);
    const usuario = await buscarUsuario(access);

    const resultado = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.excluido === true) return "indisponivel";
      return aplicar(tx, ref, { access, usuario, dados: snap.data() });
    });

    if (resultado === "indisponivel") {
      return falha(404, "NOT_FOUND", "Essa frase não está mais disponível.");
    }
    if (resultado === "aprovada") {
      return falha(409, "CONFLICT", "Essa frase já foi aprovada.");
    }

    return responder({ ok: true });
  } catch (error) {
    console.error(`[${evento}]`, error?.code || error?.message);
    return falha(500, "SERVER_ERROR", "Não foi possível atualizar a frase.");
  }
}

// PATCH /api/home/frases-lousa { id } -> aprova
export async function PATCH(request) {
  const lerId = async () => (await request.json().catch(() => null))?.id;

  return moderar(request, lerId, "FRASE_LOUSA_APROVADA", (tx, ref, { access, usuario, dados }) => {
    if (dados.aprovado === true) return "aprovada";
    tx.update(ref, {
      aprovado: true,
      aprovadoPorId: access.uid,
      aprovadoPorNome: usuario.nome,
      aprovadoPorEmail: access.email,
      aprovadoEm: Timestamp.now(),
    });
    return "ok";
  });
}

// DELETE /api/home/frases-lousa?id=... -> recusa uma pendente ou retira uma publicada.
// Exclusão soft: o documento continua no banco, marcado como excluído.
export async function DELETE(request) {
  const lerId = () => new URL(request.url).searchParams.get("id");

  return moderar(request, lerId, "FRASE_LOUSA_EXCLUIDA", (tx, ref, { access, usuario }) => {
    tx.update(ref, {
      excluido: true,
      excluidoPorId: access.uid,
      excluidoPorNome: usuario.nome,
      excluidoEm: Timestamp.now(),
    });
    return "ok";
  });
}
