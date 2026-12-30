import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { normalizeUf } from "@/constants/brasil-ufs";
import {
  APOIO_STATUS_MAP,
  APOIO_SUBSTATUS_MAP,
  CRITICIDADES_RECRUTAMENTO,
} from "@/constants/recrutamento";
import {
  APOIO_COLLECTION,
  buildApoioHistoricoEntry,
  formatApoioResponse,
  queryApoioSolicitacoes,
  resolveOperadorNome,
  sanitizeApoioCategorias,
  validateApoioStatusAndSubstatus,
} from "@/lib/recrutamento-apoio";

const CRITICIDADES_VALIDAS = new Set(CRITICIDADES_RECRUTAMENTO.map((c) => c.id));

// GET /api/recrutamento/recrutamento-agentes/apoio
// Retorna até 40 solicitações de apoio filtradas via query no Firestore
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: "recrutamento-recrutamento-agentes",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const result = await queryApoioSolicitacoes({
      status: searchParams.get("status") || "",
      substatus: searchParams.get("substatus") || "",
      uf: searchParams.get("uf") || "",
      criticidade: searchParams.get("criticidade") || "",
      categoria: searchParams.get("categoria") || "",
      q: searchParams.get("q") || "",
    });

    return NextResponse.json({
      ...result,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_APOIO_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar solicitações de apoio.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/recrutamento/recrutamento-agentes/apoio
// Atualiza status/substatus, adiciona tratativa ou edita dados da solicitação
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "recrutamento-recrutamento-agentes",
      acao: "editar_recrutamento_agentes",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const action =
      typeof body?.action === "string" ? body.action.trim() : "alterar_status";

    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador da solicitação é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection(APOIO_COLLECTION).doc(id);
    const snap = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação de apoio não encontrada." },
        { status: 404 }
      );
    }

    const existingData = snap.data() || {};
    const existingHistorico = Array.isArray(existingData.historico)
      ? existingData.historico
      : [];
    const session = await getSession();
    const autorNome = await resolveOperadorNome(auth.access.uid, session);
    const agora = Timestamp.now();

    if (action === "adicionar_tratativa") {
      const descricao =
        typeof body?.descricao === "string" ? body.descricao.trim() : "";
      if (!descricao) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            title: "Tratativa obrigatória",
            error: "Escreva o texto da tratativa antes de registrar.",
          },
          { status: 400 }
        );
      }

      const novaEntrada = buildApoioHistoricoEntry({
        tipo: "tratativa",
        statusAnterior: existingData.status || null,
        statusNovo: existingData.status || null,
        substatusNovo: existingData.substatus || null,
        descricao,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      });

      const nextHistorico = [...existingHistorico, novaEntrada];
      await docRef.update({
        historico: nextHistorico,
        atualizadoEm: agora,
      });

      await auditLog("recrutamento_apoio_tratativa", {
        ip,
        atualizadoPorUid: auth.access.uid,
        apoioId: id,
        protocolo: existingData.protocolo || "",
      });

      return NextResponse.json({
        success: true,
        solicitacao: formatApoioResponse(id, {
          ...existingData,
          historico: nextHistorico,
          atualizadoEm: agora,
        }),
      });
    }

    if (action === "editar") {
      const ufRaw = typeof body?.uf === "string" ? body.uf.trim() : "";
      const uf = ufRaw ? normalizeUf(ufRaw) : "";
      if (ufRaw && !uf) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Selecione uma UF válida." },
          { status: 400 }
        );
      }

      const cidade =
        typeof body?.cidade === "string" ? body.cidade.trim() : "";
      const enderecoReferencia =
        typeof body?.enderecoReferencia === "string"
          ? body.enderecoReferencia.trim()
          : "";
      const criticidadeRaw =
        typeof body?.criticidade === "string"
          ? body.criticidade.trim()
          : existingData.criticidade || "media";
      const criticidade = CRITICIDADES_VALIDAS.has(criticidadeRaw)
        ? criticidadeRaw
        : "media";
      const categorias = sanitizeApoioCategorias(body?.categorias);
      const prazoDesejado =
        typeof body?.prazoDesejado === "string"
          ? body.prazoDesejado.trim()
          : "";
      const observacoes =
        typeof body?.observacoes === "string" ? body.observacoes.trim() : "";

      const updateFields = {
        uf,
        cidade,
        enderecoReferencia,
        criticidade,
        categorias:
          categorias.length > 0
            ? categorias
            : existingData.categorias || ["pronta_resposta"],
        prazoDesejado,
        observacoes,
        atualizadoEm: agora,
      };

      const novaEntrada = buildApoioHistoricoEntry({
        tipo: "edicao",
        statusAnterior: existingData.status || null,
        statusNovo: existingData.status || null,
        substatusNovo: existingData.substatus || null,
        descricao: "Dados da solicitação atualizados pelo analista.",
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      });

      const nextHistorico = [...existingHistorico, novaEntrada];
      await docRef.update({
        ...updateFields,
        historico: nextHistorico,
      });

      await auditLog("recrutamento_apoio_editado", {
        ip,
        atualizadoPorUid: auth.access.uid,
        apoioId: id,
        protocolo: existingData.protocolo || "",
      });

      return NextResponse.json({
        success: true,
        solicitacao: formatApoioResponse(id, {
          ...existingData,
          ...updateFields,
          historico: nextHistorico,
        }),
      });
    }

    // Ação padrão: alterar_status (+ substatus obrigatório para recrutado e insucesso)
    const statusCheck = validateApoioStatusAndSubstatus(
      body?.status,
      body?.substatus
    );
    if (!statusCheck.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: statusCheck.error },
        { status: 400 }
      );
    }

    const statusAnterior = existingData.status || "solicitado";
    const substatusAnterior = existingData.substatus || null;
    const { status: novoStatus, substatus: novoSubstatus } = statusCheck;

    if (
      statusAnterior === novoStatus &&
      substatusAnterior === novoSubstatus &&
      !body?.observacaoTratativa
    ) {
      return NextResponse.json({
        success: true,
        solicitacao: formatApoioResponse(id, existingData),
      });
    }

    const nota =
      typeof body?.observacaoTratativa === "string"
        ? body.observacaoTratativa.trim()
        : "";
    const labelAnt = APOIO_STATUS_MAP[statusAnterior]?.label || statusAnterior;
    const labelNovo = APOIO_STATUS_MAP[novoStatus]?.label || novoStatus;
    const subLabelNovo = novoSubstatus
      ? APOIO_SUBSTATUS_MAP[novoSubstatus]?.label || novoSubstatus
      : null;

    let descricao = `Status alterado de ${labelAnt} para ${labelNovo}`;
    if (subLabelNovo) {
      descricao += ` (${subLabelNovo})`;
    }
    descricao += nota ? `. Obs.: ${nota}` : ".";

    const novaEntrada = buildApoioHistoricoEntry({
      tipo: "status",
      statusAnterior,
      statusNovo: novoStatus,
      substatusNovo: novoSubstatus,
      descricao,
      autorUid: auth.access.uid,
      autorNome,
      criadoEm: agora,
    });

    const nextHistorico = [...existingHistorico, novaEntrada];
    await docRef.update({
      status: novoStatus,
      substatus: novoSubstatus,
      historico: nextHistorico,
      atualizadoEm: agora,
    });

    await auditLog("recrutamento_apoio_status_alterado", {
      ip,
      atualizadoPorUid: auth.access.uid,
      apoioId: id,
      protocolo: existingData.protocolo || "",
      statusAnterior,
      statusNovo: novoStatus,
      substatusNovo: novoSubstatus,
    });

    return NextResponse.json({
      success: true,
      solicitacao: formatApoioResponse(id, {
        ...existingData,
        status: novoStatus,
        substatus: novoSubstatus,
        historico: nextHistorico,
        atualizadoEm: agora,
      }),
    });
  } catch (error) {
    console.error("[RECRUTAMENTO_APOIO_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível atualizar a solicitação de apoio.",
      },
      { status: 500 }
    );
  }
}
