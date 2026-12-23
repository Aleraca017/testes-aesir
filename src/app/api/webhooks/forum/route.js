import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { auditLog, getClientIp } from "@/lib/security";
import {
  FORUM_EVENTO_ESTADOS,
  FORUM_EVENTOS_VALIDOS,
  FORUM_MAX_WEBHOOK_BYTES,
  gerarChaveDeduplicacaoRetorno,
  removerCaracteresInvisiveis,
  verificarAssinaturaForum,
} from "@/lib/forum-demandas";

const DEMANDAS_COLLECTION = "planner_demandas";
const RETORNOS_COLLECTION = "planner_forum_retornos";

const STATUS_VALIDOS = [
  "pendentes",
  "aprovadas",
  "em_andamento",
  "em_revisao",
  "concluidas",
];

function gerarEventoId() {
  return `evt_forum_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function parseOptionalInt(value) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

function montarMensagemHistorico({ evento, entrada, demandaNumero, motivo }) {
  const refEntrada = entrada !== null ? `Entrada #${entrada}` : "Entrada";
  const refDemanda =
    demandaNumero !== null ? `Demanda #${demandaNumero}` : "demanda";

  switch (evento) {
    case "virou_demanda":
      return `${refEntrada} aprovada na triagem do Fórum e convertida na ${refDemanda}.`;
    case "recusada":
      return motivo
        ? `${refEntrada} recusada na triagem do Fórum. Motivo: ${motivo}`
        : `${refEntrada} recusada na triagem do Fórum.`;
    case "duplicada":
      return `${refEntrada} marcada no Fórum como duplicada da ${refDemanda}.`;
    case "entregue":
      return `${refDemanda} marcada como entregue pelo Fórum.`;
    case "nao_vai_seguir":
      return `${refDemanda} encerrada no Fórum (Não vai seguir).`;
    default:
      return `Atualização recebida do Fórum (${evento}).`;
  }
}

async function localizarDemandaRef(idExterno) {
  const byForumId = await adminDb
    .collection(DEMANDAS_COLLECTION)
    .where("forum.idExterno", "==", idExterno)
    .limit(1)
    .get();

  if (!byForumId.empty) {
    return byForumId.docs[0].ref;
  }

  const byProtocolo = await adminDb
    .collection(DEMANDAS_COLLECTION)
    .where("protocolo", "==", idExterno)
    .limit(1)
    .get();

  if (!byProtocolo.empty) {
    return byProtocolo.docs[0].ref;
  }

  if (!idExterno.includes("/")) {
    const directRef = adminDb.collection(DEMANDAS_COLLECTION).doc(idExterno);
    const directSnap = await directRef.get();
    if (directSnap.exists) {
      return directRef;
    }
  }

  return null;
}

// POST /api/webhooks/forum -> Recebe avisos assinados (HMAC-SHA256) do Fórum de Demandas
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!adminDb) {
      return NextResponse.json(
        { ok: false, error: "Serviço temporariamente indisponível." },
        { status: 503 }
      );
    }

    const contentLengthHeader = Number(request.headers.get("content-length"));
    if (
      Number.isFinite(contentLengthHeader) &&
      contentLengthHeader > FORUM_MAX_WEBHOOK_BYTES
    ) {
      return NextResponse.json(
        { ok: false, error: "Payload acima do limite permitido." },
        { status: 413 }
      );
    }

    // 1) Ler o corpo cru (bytes exatos antes de qualquer parse JSON — seção 3.3)
    const rawArrayBuffer = await request.arrayBuffer();
    const rawBuf = Buffer.from(rawArrayBuffer);

    if (rawBuf.byteLength === 0) {
      return NextResponse.json(
        { ok: false, error: "Corpo vazio." },
        { status: 400 }
      );
    }

    if (rawBuf.byteLength > FORUM_MAX_WEBHOOK_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Payload acima do limite permitido." },
        { status: 413 }
      );
    }

    // 2) Validar assinatura HMAC-SHA256 e janela de 5 minutos (seção 3.3)
    const timestamp = request.headers.get("x-forum-timestamp");
    const assinatura = request.headers.get("x-forum-assinatura");
    const retornoId = (request.headers.get("x-forum-retorno-id") || "").trim();

    const validacao = verificarAssinaturaForum({
      timestamp,
      assinatura,
      corpoCru: rawBuf,
    });

    if (!validacao.ok) {
      await auditLog("PLANNER_FORUM_WEBHOOK_RECUSADO", {
        ip,
        reason: validacao.reason,
        hasRetornoId: Boolean(retornoId),
      }).catch(() => {});

      return NextResponse.json(
        { ok: false, error: "Assinatura inválida." },
        { status: 401 }
      );
    }

    // 3) Somente após assinatura válida, fazer o parse do JSON
    let aviso;
    try {
      aviso = JSON.parse(rawBuf.toString("utf8"));
    } catch {
      return NextResponse.json(
        { ok: false, error: "JSON inválido." },
        { status: 400 }
      );
    }

    if (!aviso || typeof aviso !== "object" || Array.isArray(aviso)) {
      return NextResponse.json(
        { ok: false, error: "Corpo deve ser um objeto JSON." },
        { status: 400 }
      );
    }

    const evento =
      typeof aviso.evento === "string" ? aviso.evento.trim() : "";
    const idExterno =
      typeof aviso.id_externo === "string" ? aviso.id_externo.trim() : "";

    if (!FORUM_EVENTOS_VALIDOS.includes(evento)) {
      return NextResponse.json(
        { ok: false, error: "Evento desconhecido." },
        { status: 400 }
      );
    }

    if (!idExterno || idExterno.length > 100) {
      return NextResponse.json(
        { ok: false, error: "Campo id_externo ausente ou inválido." },
        { status: 400 }
      );
    }

    const entradaNumero = parseOptionalInt(aviso.entrada);
    const demandaNumero =
      evento === "recusada" ? null : parseOptionalInt(aviso.demanda);
    const estadoTexto =
      typeof aviso.estado === "string" && aviso.estado.trim()
        ? removerCaracteresInvisiveis(aviso.estado).trim().slice(0, 80)
        : FORUM_EVENTO_ESTADOS[evento] || evento;

    // Seção 3.4 e 5: apenas o evento "recusada" traz motivo; "nao_vai_seguir" nunca traz motivo
    const motivo =
      evento === "recusada" && typeof aviso.motivo === "string"
        ? removerCaracteresInvisiveis(aviso.motivo).trim().slice(0, 2000)
        : "";

    const emIso =
      typeof aviso.em === "string" && aviso.em.trim()
        ? aviso.em.trim().slice(0, 64)
        : new Date().toISOString();

    const retornoRef = retornoId
      ? adminDb
          .collection(RETORNOS_COLLECTION)
          .doc(gerarChaveDeduplicacaoRetorno(retornoId))
      : null;

    // 4) Verificação rápida de deduplicação antes de buscar demanda (seção 3.7)
    if (retornoRef) {
      const existingRetorno = await retornoRef.get();
      if (existingRetorno.exists) {
        return NextResponse.json({ ok: true, deduplicado: true }, { status: 200 });
      }
    }

    const demandaRef = await localizarDemandaRef(idExterno);
    const agora = Timestamp.now();

    // 5) Transação atômica: garante deduplicação sob concorrência + atualização consistente
    const txResult = await adminDb.runTransaction(async (tx) => {
      if (retornoRef) {
        const retornoSnap = await tx.get(retornoRef);
        if (retornoSnap.exists) {
          return { deduplicado: true, encontrado: false, demandaDocId: null };
        }
      }

      let encontrado = false;
      let demandaDocId = null;
      let statusAnterior = null;
      let novoStatus = null;

      if (demandaRef) {
        const demandaSnap = await tx.get(demandaRef);
        if (demandaSnap.exists) {
          encontrado = true;
          demandaDocId = demandaSnap.id;

          const docData = demandaSnap.data() || {};
          const forumAtual =
            docData.forum && typeof docData.forum === "object"
              ? docData.forum
              : {};

          statusAnterior = STATUS_VALIDOS.includes(docData.status)
            ? docData.status
            : "pendentes";
          novoStatus = statusAnterior;

          if (evento === "virou_demanda" && statusAnterior === "pendentes") {
            novoStatus = "aprovadas";
          } else if (evento === "entregue") {
            novoStatus = "concluidas";
          }

          const entradaFinal =
            entradaNumero !== null
              ? entradaNumero
              : typeof forumAtual.entradaNumero === "number"
              ? forumAtual.entradaNumero
              : null;

          const demandaFinal =
            evento === "recusada"
              ? null
              : demandaNumero !== null
              ? demandaNumero
              : typeof forumAtual.demandaNumero === "number"
              ? forumAtual.demandaNumero
              : null;

          const mensagemEvento = montarMensagemHistorico({
            evento,
            entrada: entradaFinal,
            demandaNumero: demandaFinal,
            motivo,
          });

          const historicoAtual = Array.isArray(docData.historico)
            ? docData.historico
            : [];

          const novoHistorico = [
            ...historicoAtual,
            {
              id: gerarEventoId(),
              tipo: "forum_retorno",
              forumEvento: evento,
              deStatus: statusAnterior,
              paraStatus: novoStatus,
              autorUid: "forum_demandas",
              autorNome: "Fórum de Demandas",
              autorEmail: "",
              mensagem: mensagemEvento,
              data: agora,
            },
          ];

          const forumAtualizado = {
            ...forumAtual,
            idExterno: forumAtual.idExterno || idExterno,
            statusEnvio: "enviado",
            entradaNumero: entradaFinal,
            demandaNumero: demandaFinal,
            estado: estadoTexto,
            ultimoEvento: evento,
            motivoRecusa: evento === "recusada" ? motivo : "",
            ultimoRetornoEm: agora,
            ultimoRetornoId: retornoId || forumAtual.ultimoRetornoId || "",
            ultimoEventoEm: emIso,
            ultimoErro: "",
          };

          const updates = {
            status: novoStatus,
            atualizadoEm: agora,
            forum: forumAtualizado,
            historico: novoHistorico,
          };

          if (evento === "virou_demanda" && statusAnterior === "pendentes") {
            if (!docData.aprovadoPorNome) {
              updates.aprovadoPorNome = "Fórum de Demandas";
            }
            if (!docData.aprovadoEm) {
              updates.aprovadoEm = agora;
            }
          }

          if (evento === "entregue" && !docData.dataFinalizacao) {
            updates.dataFinalizacao = agora;
          }

          tx.update(demandaRef, updates);
        }
      }

      if (retornoRef) {
        tx.set(retornoRef, {
          retornoId,
          evento,
          idExterno,
          entrada: entradaNumero,
          demanda: demandaNumero,
          estado: estadoTexto,
          motivo: evento === "recusada" ? motivo : "",
          em: emIso,
          demandaDocId,
          encontrado,
          statusAnterior,
          novoStatus,
          recebidoEm: agora,
        });
      }

      return {
        deduplicado: false,
        encontrado,
        demandaDocId,
        statusAnterior,
        novoStatus,
      };
    });

    if (txResult.deduplicado) {
      return NextResponse.json({ ok: true, deduplicado: true }, { status: 200 });
    }

    // Registro de auditoria em melhor esforço sem atrasar/falhar o 200
    await auditLog("PLANNER_FORUM_WEBHOOK_PROCESSADO", {
      ip,
      retornoId: retornoId || null,
      evento,
      idExterno,
      entrada: entradaNumero,
      demanda: demandaNumero,
      encontrado: txResult.encontrado,
      demandaDocId: txResult.demandaDocId,
      statusAnterior: txResult.statusAnterior,
      novoStatus: txResult.novoStatus,
    }).catch(() => {});

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error(
      "[FORUM_WEBHOOK_POST]",
      error?.code || error?.message || "erro_desconhecido"
    );
    return NextResponse.json(
      { ok: false, error: "Erro interno ao processar retorno do Fórum." },
      { status: 500 }
    );
  }
}
