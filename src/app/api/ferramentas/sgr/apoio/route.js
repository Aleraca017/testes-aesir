import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  APOIO_COLLECTION,
  buildApoioHistoricoEntry,
  formatApoioResponse,
  gerarProtocoloApoioUnico,
  notificarPowerAutomateApoioAgentes,
  resolveOperadorNome,
  validateCreateApoioPayload,
} from "@/lib/recrutamento-apoio";

// POST /api/ferramentas/sgr/apoio -> Gera solicitação de apoio para o Recrutamento buscar agente na localidade
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "ferramentas-sgr", request });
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
    const validated = validateCreateApoioPayload(body);

    if (!validated.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: validated.title,
          error: validated.error,
        },
        { status: 400 }
      );
    }

    const session = await getSession();
    const autorNome = await resolveOperadorNome(auth.access.uid, session);
    const protocolo = await gerarProtocoloApoioUnico();
    const agora = Timestamp.now();

    const localResumo = [validated.fields.cidade, validated.fields.uf]
      .filter(Boolean)
      .join("/");

    const historicoInicial = [
      buildApoioHistoricoEntry({
        tipo: "criacao",
        statusAnterior: null,
        statusNovo: "solicitado",
        substatusNovo: null,
        descricao: localResumo
          ? `Solicitação de apoio ${protocolo} aberta via SGR para ${localResumo}.`
          : `Solicitação de apoio ${protocolo} aberta via SGR.`,
        autorUid: auth.access.uid,
        autorNome,
        criadoEm: agora,
      }),
    ];

    const docData = {
      protocolo,
      origem: "sgr",
      ...validated.fields,
      status: "solicitado",
      substatus: null,
      solicitadoPorUid: auth.access.uid,
      solicitadoPorNome: autorNome,
      solicitadoPorEmail: auth.access.email || session?.email || "",
      historico: historicoInicial,
      criadoEm: agora,
      atualizadoEm: agora,
    };

    const docRef = await adminDb.collection(APOIO_COLLECTION).add(docData);
    const solicitacaoFormatada = formatApoioResponse(docRef.id, docData);

    await auditLog("sgr_apoio_recrutamento_solicitado", {
      ip,
      solicitadoPorUid: auth.access.uid,
      apoioId: docRef.id,
      protocolo,
      uf: docData.uf,
      cidade: docData.cidade,
      criticidade: docData.criticidade,
    });

    const automateResult = await notificarPowerAutomateApoioAgentes(
      solicitacaoFormatada
    );

    return NextResponse.json(
      {
        success: true,
        solicitacao: solicitacaoFormatada,
        automateNotificado: Boolean(automateResult?.sent),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[SGR_APOIO_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao solicitar apoio",
        error: "Não foi possível registrar a solicitação de apoio.",
      },
      { status: 500 }
    );
  }
}
