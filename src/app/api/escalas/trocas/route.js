import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { hasPermission } from "@/lib/access";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  extractTrocaComUids,
  getTodayDateKeySaoPaulo,
  isDataAnterior,
  isMesmaSemana,
  isMesmoMes,
  isoToLocalDateKey,
  parseDateParts,
  resolverEscalaParaData,
} from "@/lib/escalas-utils";
import {
  carregarEscalasDoUsuario,
  dateKeyToMesReferencia,
  dateKeyToTimestamp,
  enriquecerTrocasWfm,
  notificarPowerAutomateTrocaWfm,
  serializeTimestamp,
} from "@/lib/trocas-wfm-server";

// POST /api/escalas/trocas -> Cria solicitação de troca de folga (12x36) ou home office (5x2)
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não permitida." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "escalas-minha-escala",
      acao: "solicitar_trocas_wfm",
      request,
    });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    const uid = session?.uid;
    if (!uid) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida." },
        { status: 401 }
      );
    }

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
    const dataFolgaSolicitante =
      typeof body?.dataFolgaSolicitante === "string"
        ? body.dataFolgaSolicitante.trim()
        : "";
    const dataFolgaColega =
      typeof body?.dataFolgaColega === "string"
        ? body.dataFolgaColega.trim()
        : "";
    const solicitadoId =
      typeof body?.solicitadoId === "string" ? body.solicitadoId.trim() : "";
    const escalaIdInformada =
      typeof body?.escalaId === "string" ? body.escalaId.trim() : "";

    if (!parseDateParts(dataFolgaSolicitante)) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error: "Informe uma data válida para a solicitação de troca.",
        },
        { status: 400 }
      );
    }

    const todayKey = getTodayDateKeySaoPaulo();
    if (isDataAnterior(dataFolgaSolicitante, todayKey)) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error:
            "Não é permitido solicitar trocas em datas anteriores à data atual.",
        },
        { status: 400 }
      );
    }

    const [escalas, userDocSnap, trocasAtivasSnap] = await Promise.all([
      carregarEscalasDoUsuario(uid),
      adminDb.collection("usuarios").doc(uid).get(),
      adminDb
        .collection("trocas_wfm")
        .where("solicitanteId", "==", uid)
        .get(),
    ]);

    const userData = userDocSnap.exists ? userDocSnap.data() : {};

    // Localiza a escala do solicitante válida para a data selecionada
    let listaCandidatas = escalas;
    if (escalaIdInformada) {
      const encontrada = escalas.find((e) => e.id === escalaIdInformada);
      if (encontrada) listaCandidatas = [encontrada];
    }

    const avaliacaoOrigem = resolverEscalaParaData(
      listaCandidatas,
      dataFolgaSolicitante
    );
    if (!avaliacaoOrigem || !avaliacaoOrigem.escala) {
      return NextResponse.json(
        {
          code: "VALIDATION_ERROR",
          error:
            "Você não possui escala com vínculo ativo para a data selecionada.",
        },
        { status: 400 }
      );
    }

    const escala = avaliacaoOrigem.escala;
    const tipo = escala.tipo === "5x2" ? "5x2" : "12x36";

    // Impede solicitação duplicada na mesma data ainda pendente/aprovada
    let conflitoExistente = false;
    trocasAtivasSnap.forEach((doc) => {
      const d = doc.data();
      if (d?.status === "cancelado") return;
      const existenteKey = isoToLocalDateKey(
        serializeTimestamp(d?.dataFolgaSolicitante)
      );
      if (existenteKey === dataFolgaSolicitante) {
        conflitoExistente = true;
      }
    });

    if (conflitoExistente) {
      return NextResponse.json(
        {
          code: "CONFLICT",
          error:
            "Já existe uma solicitação ativa ou aprovada para esta mesma data.",
        },
        { status: 409 }
      );
    }

    const agora = Timestamp.now();
    const diretoriaNome =
      escala.diretoria || userData?.diretoriaNome || userData?.diretoria || "";
    const diretoriaUid = escala.diretoriaId || userData?.diretoriaId || "";

    let novoDocPayload = null;

    if (tipo === "5x2") {
      if (avaliacaoOrigem.status !== "home_office") {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 5x2, selecione um dia originalmente configurado como Home Office para trocar.",
          },
          { status: 400 }
        );
      }

      if (!parseDateParts(dataFolgaColega)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Selecione o novo dia desejado para realizar o Home Office.",
          },
          { status: 400 }
        );
      }

      if (isDataAnterior(dataFolgaColega, todayKey)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Não é permitido solicitar trocas em datas anteriores à data atual.",
          },
          { status: 400 }
        );
      }

      if (dataFolgaColega === dataFolgaSolicitante) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "O novo dia de Home Office deve ser diferente do original.",
          },
          { status: 400 }
        );
      }

      if (!isMesmaSemana(dataFolgaSolicitante, dataFolgaColega)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 5x2, a troca de Home Office deve ser realizada dentro da mesma semana.",
          },
          { status: 400 }
        );
      }

      const avaliacaoDestino = resolverEscalaParaData([escala], dataFolgaColega);
      if (!avaliacaoDestino || avaliacaoDestino.status !== "presencial") {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "O novo dia de Home Office deve ser um dia útil presencial válido na sua escala 5x2.",
          },
          { status: 400 }
        );
      }

      novoDocPayload = {
        aprovadoEm: null,
        aprovadoPorNome: "",
        aprovadoPorUid: "",
        atualizadoEm: agora,
        criadoEm: agora,
        dataFolgaColega: dateKeyToTimestamp(dataFolgaColega),
        dataFolgaSolicitante: dateKeyToTimestamp(dataFolgaSolicitante),
        diretoriaNome,
        diretoriaUid,
        escalaId: escala.id,
        mesReferencia: dateKeyToMesReferencia(dataFolgaSolicitante),
        solicitanteId: uid,
        solicitadoId: "",
        status: "aguardando supervisor",
        tipo: "5x2",
      };
    } else {
      // Caso 12x36: o solicitante seleciona um dia de plantão (trabalhado) em que deseja folgar
      if (!isMesmoMes(dataFolgaSolicitante, todayKey)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 12x36, as trocas devem ser realizadas dentro do mês atual (não são permitidos meses posteriores).",
          },
          { status: 400 }
        );
      }

      if (
        avaliacaoOrigem.status !== "trabalho_12x36_dia" &&
        avaliacaoOrigem.status !== "trabalho_12x36_noite"
      ) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 12x36, selecione um dia trabalhado (plantão) em que deseja solicitar folga.",
          },
          { status: 400 }
        );
      }

      if (!solicitadoId) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "Selecione o funcionário com quem deseja realizar a troca.",
          },
          { status: 400 }
        );
      }

      const permitidos = extractTrocaComUids(userData?.trocaCom, uid);
      if (!permitidos.includes(solicitadoId)) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "O funcionário selecionado não está habilitado no seu campo trocaCom.",
          },
          { status: 403 }
        );
      }

      const colegaSnap = await adminDb
        .collection("usuarios")
        .doc(solicitadoId)
        .get();
      if (!colegaSnap.exists) {
        return NextResponse.json(
          {
            code: "NOT_FOUND",
            error: "Funcionário selecionado não encontrado.",
          },
          { status: 404 }
        );
      }

      novoDocPayload = {
        aprovadoEm: null,
        aprovadoPorNome: "",
        aprovadoPorUid: "",
        atualizadoEm: agora,
        criadoEm: agora,
        dataFolgaColega: null,
        dataFolgaSolicitante: dateKeyToTimestamp(dataFolgaSolicitante),
        diretoriaNome,
        diretoriaUid,
        escalaId: escala.id,
        mesReferencia: dateKeyToMesReferencia(dataFolgaSolicitante),
        solicitanteId: uid,
        solicitadoId,
        status: "aguardando solicitado",
        tipo: "12x36",
      };
    }

    const createdRef = await adminDb
      .collection("trocas_wfm")
      .add(novoDocPayload);
    const createdSnap = await createdRef.get();
    const [trocaEnriquecida] = await enriquecerTrocasWfm([createdSnap]);

    await auditLog("TROCA_WFM_CRIADA", {
      ip,
      uid,
      trocaId: createdRef.id,
      tipo,
      status: novoDocPayload.status,
      solicitadoId: novoDocPayload.solicitadoId || null,
    });

    await notificarPowerAutomateTrocaWfm(trocaEnriquecida);

    return NextResponse.json({ troca: trocaEnriquecida }, { status: 201 });
  } catch (error) {
    console.error("[TROCAS_WFM_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao registrar solicitação de troca.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/escalas/trocas -> Colega propõe sua folga, solicitante concorda ou parte interessada cancela
export async function PATCH(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não permitida." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: "escalas-minha-escala", request });
    if (!auth.ok) return auth.response;

    const session = await getSession();
    const uid = session?.uid;
    if (!uid) {
      return NextResponse.json(
        { code: "UNAUTHORIZED", error: "Sessão inválida." },
        { status: 401 }
      );
    }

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
    const action = typeof body?.action === "string" ? body.action.trim() : "";
    const dataFolgaColega =
      typeof body?.dataFolgaColega === "string"
        ? body.dataFolgaColega.trim()
        : "";

    if (!id || !action) {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", error: "Dados da ação incompletos." },
        { status: 400 }
      );
    }

    const trocaRef = adminDb.collection("trocas_wfm").doc(id);
    const trocaSnap = await trocaRef.get();
    if (!trocaSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Solicitação de troca não encontrada." },
        { status: 404 }
      );
    }

    const docData = trocaSnap.data() || {};
    const agora = Timestamp.now();
    let updates = null;

    if (action === "responder_solicitado") {
      if (docData.solicitadoId !== uid) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Apenas o funcionário solicitado pode responder esta etapa.",
          },
          { status: 403 }
        );
      }

      if (docData.status !== "aguardando solicitado" || docData.tipo !== "12x36") {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "Esta solicitação não está aguardando resposta do colega.",
          },
          { status: 400 }
        );
      }

      if (!parseDateParts(dataFolgaColega)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "Informe uma data válida para a sua folga na troca.",
          },
          { status: 400 }
        );
      }

      const todayKey = getTodayDateKeySaoPaulo();
      if (isDataAnterior(dataFolgaColega, todayKey)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Não é permitido selecionar datas anteriores à data atual para a troca.",
          },
          { status: 400 }
        );
      }

      if (!isMesmoMes(dataFolgaColega, todayKey)) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 12x36, as trocas devem ser realizadas dentro do mês atual.",
          },
          { status: 400 }
        );
      }

      const dataSolicitanteKey = isoToLocalDateKey(
        serializeTimestamp(docData.dataFolgaSolicitante)
      );
      if (dataFolgaColega === dataSolicitanteKey) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "A sua data de folga deve ser diferente da data selecionada pelo solicitante.",
          },
          { status: 400 }
        );
      }

      if (
        dataSolicitanteKey &&
        !isMesmoMes(dataFolgaColega, dataSolicitanteKey)
      ) {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error:
              "Na escala 12x36, a folga escolhida deve estar dentro do mesmo mês da troca.",
          },
          { status: 400 }
        );
      }

      // Valida se a data escolhida pelo colega é de fato um dia trabalhado (plantão) na sua escala 12x36
      const escalasColega = await carregarEscalasDoUsuario(uid);
      if (escalasColega.length > 0) {
        const avaliacaoColega = resolverEscalaParaData(
          escalasColega,
          dataFolgaColega
        );
        if (
          avaliacaoColega &&
          avaliacaoColega.escala?.tipo === "12x36" &&
          avaliacaoColega.status !== "trabalho_12x36_dia" &&
          avaliacaoColega.status !== "trabalho_12x36_noite"
        ) {
          return NextResponse.json(
            {
              code: "VALIDATION_ERROR",
              error:
                "Selecione um dia trabalhado (plantão) na sua escala 12x36 para trocar por folga.",
            },
            { status: 400 }
          );
        }
      }

      updates = {
        dataFolgaColega: dateKeyToTimestamp(dataFolgaColega),
        status: "aguardando solicitante",
        atualizadoEm: agora,
      };
    } else if (action === "confirmar_solicitante") {
      if (!hasPermission(auth.access, "solicitar_trocas_wfm")) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error:
              "Permissão 'solicitar_trocas_wfm' necessária para confirmar a troca.",
          },
          { status: 403 }
        );
      }

      if (docData.solicitanteId !== uid) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Apenas o solicitante pode confirmar a proposta do colega.",
          },
          { status: 403 }
        );
      }

      if (docData.status !== "aguardando solicitante") {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "Esta solicitação não está aguardando confirmação do solicitante.",
          },
          { status: 400 }
        );
      }

      updates = {
        status: "aguardando supervisor",
        atualizadoEm: agora,
      };
    } else if (action === "cancelar") {
      if (docData.solicitanteId !== uid && docData.solicitadoId !== uid) {
        return NextResponse.json(
          {
            code: "FORBIDDEN",
            error: "Você não participa desta solicitação de troca.",
          },
          { status: 403 }
        );
      }

      if (docData.status === "aprovado" || docData.status === "cancelado") {
        return NextResponse.json(
          {
            code: "VALIDATION_ERROR",
            error: "Solicitações já finalizadas não podem ser canceladas.",
          },
          { status: 400 }
        );
      }

      updates = {
        status: "cancelado",
        atualizadoEm: agora,
      };
    } else {
      return NextResponse.json(
        { code: "VALIDATION_ERROR", error: "Ação inválida." },
        { status: 400 }
      );
    }

    await trocaRef.update(updates);
    const updatedSnap = await trocaRef.get();
    const [trocaEnriquecida] = await enriquecerTrocasWfm([updatedSnap]);

    await auditLog("TROCA_WFM_ATUALIZADA", {
      ip,
      uid,
      trocaId: id,
      action,
      novoStatus: updates.status,
    });

    if (
      action === "responder_solicitado" ||
      action === "confirmar_solicitante"
    ) {
      await notificarPowerAutomateTrocaWfm(trocaEnriquecida);
    }

    return NextResponse.json({ troca: trocaEnriquecida });
  } catch (error) {
    console.error("[TROCAS_WFM_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao atualizar solicitação de troca.",
      },
      { status: 500 }
    );
  }
}

