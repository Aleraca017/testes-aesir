import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  sanitizeTrilhaStatus,
  sanitizeTiposConclusaoSubstatus,
  computeTicketTrilhaState,
  findOptionInEtapas,
  normalizeGlobalStatus,
  isGlobalCancelledStatus,
  isGlobalSuspensoStatus,
  getTiposConclusaoForOption,
} from "@/lib/solicitacao-trilha";

function toIsoStringOrNull(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") {
    return val.toDate().toISOString();
  }
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

// GET /api/tickets/interno/tratativas/[id] -> Retorna os dados completos do ticket para a tela de tratativa
export async function GET(request, context) {
  try {
    const auth = await authorize({
      rota: "tickets-interno-tratativas",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const [ticketSnap, userSnap, pagamentosCountSnap] = await Promise.all([
      adminDb.collection("tickets").doc(ticketId).get(),
      adminDb.collection("usuarios").doc(uid).get(),
      adminDb
        .collection("pagamentos")
        .where("ticketId", "==", ticketId)
        .count()
        .get()
        .catch(() => null),
    ]);
    const pagamentosCount = pagamentosCountSnap?.data?.()?.count ?? 0;

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const data = ticketSnap.data() || {};
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    // Busca tiposConclusao e trilhaStatus do modelo de solicitação (caso exista solicitacaoId)
    let tiposConclusaoModelo = [];
    let tiposConclusaoSubstatusModelo = {};
    let trilhaStatusModelo = { ativa: false, etapas: [] };
    if (data.solicitacaoId) {
      const solicSnap = await adminDb
        .collection("config_solicitacoes")
        .doc(data.solicitacaoId)
        .get();
      if (solicSnap.exists) {
        const sData = solicSnap.data() || {};
        tiposConclusaoModelo = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
        trilhaStatusModelo = sanitizeTrilhaStatus(sData.trilhaStatus);
        tiposConclusaoSubstatusModelo = sanitizeTiposConclusaoSubstatus(
          sData.tiposConclusaoSubstatus,
          tiposConclusaoModelo,
          trilhaStatusModelo
        );
      }
    }

    const rawCidade = data.cidade || data.estadoCidade?.cidade || "";
    const rawUf = data.uf || data.estadoCidade?.uf || "";
    const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
    const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";

    const dataAberturaIso =
      toIsoStringOrNull(data.dataAbertura) || toIsoStringOrNull(data.criadoEm);
    const ultimaAtualizacaoIso =
      toIsoStringOrNull(data.ultimaAtualizacao) ||
      toIsoStringOrNull(data.atualizadoEm);

    const rawStatusTicket =
      typeof data.statusTicket === "string" && data.statusTicket.trim()
        ? data.statusTicket.trim()
        : typeof data.status === "string" && data.status.trim()
        ? data.status.trim()
        : "pendente";

    const rawStatusConclusao =
      typeof data.statusConclusao === "string" && data.statusConclusao.trim()
        ? data.statusConclusao.trim()
        : typeof data.statusConclusão === "string" &&
          data.statusConclusão.trim()
        ? data.statusConclusão.trim()
        : "";

    return NextResponse.json({
      ticket: {
        id: ticketSnap.id,
        protocolo: data.protocolo || ticketSnap.id.slice(0, 8).toUpperCase(),
        titulo: data.titulo || "Sem título informado",
        clienteId: data.clienteId || "",
        clienteNome: data.clienteNome || "Cliente não informado",
        clienteCor: data.clienteCor || "#3b82f6",
        timeCliente: data.timeCliente || "",
        solicitacaoId: data.solicitacaoId || "",
        solicitacaoNome: data.solicitacaoNome || data.categoria || "Geral",
        categoria: data.solicitacaoNome || data.categoria || "Geral",
        cidade,
        uf,
        cidadeUf: cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-",
        tratadoPorUid: data.tratadoPorUid || null,
        tratadoPorNome: data.tratadoPorNome || null,
        dataAbertura: dataAberturaIso,
        ultimaAtualizacao: ultimaAtualizacaoIso,
        statusTicket: rawStatusTicket,
        substatusId: data.substatusId || null,
        substatusNome: data.substatusNome || null,
        substatusCor: data.substatusCor || null,
        substatusEtapaId: data.substatusEtapaId || null,
        statusAntesSuspensao: data.statusAntesSuspensao || null,
        substatusAntesSuspensao: data.substatusAntesSuspensao || null,
        statusConclusao: rawStatusConclusao || null,
        slaHoras: typeof data.slaHoras === "number" ? data.slaHoras : 24,
        valor: typeof data.valor === "number" ? data.valor : 0,
        uenId: data.uenId || "",
        uenNome: data.uenNome || "",
        diretoriaId: data.diretoriaId || "",
        diretoriaNome: data.diretoriaNome || "",
        criadoPorUid: data.criadoPorUid || "",
        criadoPorNome: data.criadoPorNome || "",
        criadoPorEmail: data.criadoPorEmail || "",
        respostas: Array.isArray(data.respostas) ? data.respostas : [],
        anexos: Array.isArray(data.anexos) ? data.anexos : [],
        resourcesAtivos: data.resourcesAtivos || {},
        blocoNotasInterno:
          typeof data.blocoNotasInterno === "string"
            ? data.blocoNotasInterno
            : "",
        tiposConclusaoModelo,
        tiposConclusaoSubstatusModelo,
        trilhaStatusModelo,
        pagamentoLiberado: Boolean(data.pagamentoLiberado),
        pagamentoLiberadoPorNome:
          typeof data.pagamentoLiberadoPorNome === "string"
            ? data.pagamentoLiberadoPorNome
            : null,
        pagamentoLiberadoEm: toIsoStringOrNull(data.pagamentoLiberadoEm),
        pagamentosCount,
      },
      usuario: {
        uid,
        nome: userData.nome || userData.email || "Analista",
        email: userData.email || "",
        role: auth.access.role,
        isAdmin: auth.access.isAdmin,
      },
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar os detalhes da solicitação.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/tickets/interno/tratativas/[id] -> Atualiza bloco de notas interno, status/substatus ou analista responsável
export async function PATCH(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "tickets-interno-tratativas",
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados (db interno) indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const resolvedParams = await context.params;
    const ticketId = resolvedParams?.id?.trim();

    if (!ticketId) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador do ticket inválido." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const {
      blocoNotasInterno,
      statusTicket,
      substatusId,
      statusConclusao,
      assumirTratativa,
    } = body ?? {};

    const uid = auth.access.uid;
    const ticketRef = adminDb.collection("tickets").doc(ticketId);
    const [ticketSnap, userSnap] = await Promise.all([
      ticketRef.get(),
      adminDb.collection("usuarios").doc(uid).get(),
    ]);

    if (!ticketSnap.exists) {
      return NextResponse.json(
        {
          code: "NOT_FOUND",
          error: "Solicitação não encontrada no banco de dados.",
        },
        { status: 404 }
      );
    }

    const currentData = ticketSnap.data() || {};
    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const userName = userData.nome || userData.email || "Analista";

    // Carrega configuração do modelo de solicitação (trilhaStatus e tiposConclusao)
    let tiposConclusaoModelo = [];
    let tiposConclusaoSubstatusModelo = {};
    let trilhaStatusModelo = { ativa: false, etapas: [] };
    if (currentData.solicitacaoId) {
      const solicSnap = await adminDb
        .collection("config_solicitacoes")
        .doc(currentData.solicitacaoId)
        .get();
      if (solicSnap.exists) {
        const sData = solicSnap.data() || {};
        tiposConclusaoModelo = Array.isArray(sData.tiposConclusao)
          ? sData.tiposConclusao
          : [];
        trilhaStatusModelo = sanitizeTrilhaStatus(sData.trilhaStatus);
        tiposConclusaoSubstatusModelo = sanitizeTiposConclusaoSubstatus(
          sData.tiposConclusaoSubstatus,
          tiposConclusaoModelo,
          trilhaStatusModelo
        );
      }
    }

    const hasTiposConclusao = tiposConclusaoModelo.length > 0;
    const trilhaState = computeTicketTrilhaState({
      trilhaStatus: trilhaStatusModelo,
      ticket: currentData,
    });

    const agora = Timestamp.now();
    const updatePayload = {
      ultimaAtualizacao: agora,
      atualizadoEm: agora,
    };

    if (typeof blocoNotasInterno === "string") {
      updatePayload.blocoNotasInterno = blocoNotasInterno;
    }

    if (assumirTratativa === true) {
      if (trilhaState.isTerminal) {
        return NextResponse.json(
          {
            code: "INVALID_TRANSITION",
            error:
              "Solicitações já concluídas ou canceladas não podem ser assumidas.",
          },
          { status: 400 }
        );
      }

      updatePayload.tratadoPorUid = uid;
      updatePayload.tratadoPorNome = userName;

      // Se estiver em pendente e a próxima etapa for única (sem bifurcação OU e não concluído), promove automaticamente
      if (trilhaState.autoPromoteOnAssume) {
        const { etapa, opcao } = trilhaState.autoPromoteOnAssume;
        if (trilhaState.isPersonalizada) {
          updatePayload.statusTicket = opcao.statusMacro;
          updatePayload.status = opcao.statusMacro;
          updatePayload.substatusId = opcao.id;
          updatePayload.substatusNome = opcao.nome;
          updatePayload.substatusCor = opcao.cor;
          updatePayload.substatusEtapaId = etapa.id;
        } else {
          const nextVal = opcao.ticketStatusValue || "em tratativa";
          updatePayload.statusTicket = nextVal;
          updatePayload.status = nextVal;
          updatePayload.substatusId = null;
          updatePayload.substatusNome = null;
          updatePayload.substatusCor = null;
          updatePayload.substatusEtapaId = null;
        }
      }
    } else if (
      (typeof substatusId === "string" && substatusId.trim()) ||
      (typeof statusTicket === "string" && statusTicket.trim())
    ) {
      if (!currentData.tratadoPorUid) {
        return NextResponse.json(
          {
            code: "ASSUME_REQUIRED",
            error: "Assuma a tratativa do ticket antes de alterar o status.",
          },
          { status: 400 }
        );
      }

      if (trilhaState.isTerminal) {
        return NextResponse.json(
          {
            code: "INVALID_TRANSITION",
            error:
              "Solicitações concluídas ou canceladas não podem ter o status alterado.",
          },
          { status: 400 }
        );
      }

      const cleanSubstatusId =
        typeof substatusId === "string" ? substatusId.trim() : "";
      const cleanStatusTicket =
        typeof statusTicket === "string" ? statusTicket.trim() : "";
      const normGlobalTarget = cleanStatusTicket
        ? normalizeGlobalStatus(cleanStatusTicket)
        : "";

      // Caso 1: Suspenso (disponível em qualquer etapa aberta)
      if (!cleanSubstatusId && isGlobalSuspensoStatus(normGlobalTarget)) {
        if (!trilhaState.canSuspend) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error: "Esta solicitação já está suspensa ou não pode ser suspensa.",
            },
            { status: 400 }
          );
        }

        const prevStatus =
          currentData.statusTicket || currentData.status || "pendente";
        const activeOpt = trilhaState.activeMatch?.opcao || null;
        const activeEtapa = trilhaState.activeMatch?.etapa || null;

        updatePayload.statusAntesSuspensao = prevStatus;
        updatePayload.substatusAntesSuspensao = activeOpt
          ? {
              id: activeOpt.id,
              nome: activeOpt.nome,
              cor: activeOpt.cor,
              etapaId: activeEtapa?.id || null,
              statusMacro: activeOpt.statusMacro,
            }
          : null;
        updatePayload.statusTicket = "suspenso";
        updatePayload.status = "suspenso";
        updatePayload.statusConclusao = null;
      }
      // Caso 2: Cancelado Interno / Cancelado Cliente (disponível em qualquer etapa aberta)
      else if (!cleanSubstatusId && isGlobalCancelledStatus(normGlobalTarget)) {
        if (!trilhaState.canCancel) {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error: "Não é possível cancelar esta solicitação no estado atual.",
            },
            { status: 400 }
          );
        }

        updatePayload.statusTicket = normGlobalTarget;
        updatePayload.status = normGlobalTarget;
        updatePayload.substatusId = null;
        updatePayload.substatusNome = null;
        updatePayload.substatusCor = null;
        updatePayload.substatusEtapaId = null;
        updatePayload.statusAntesSuspensao = null;
        updatePayload.substatusAntesSuspensao = null;
        updatePayload.statusConclusao = null;
      }
      // Caso 3: Transição para uma opção/etapa da trilha (personalizada ou padrão)
      else {
        const targetMatch = findOptionInEtapas(trilhaState.etapas, {
          substatusId: cleanSubstatusId || null,
          statusTicket: !cleanSubstatusId ? cleanStatusTicket : null,
        });

        if (targetMatch) {
          const { etapa: targetEtapa, opcao: targetOpt } = targetMatch;
          const isSameActiveOption =
            !trilhaState.isSuspenso &&
            trilhaState.activeMatch?.opcao?.id === targetOpt.id;

          if (
            !isSameActiveOption &&
            !trilhaState.allowedOptionIds.has(targetOpt.id)
          ) {
            return NextResponse.json(
              {
                code: "INVALID_TRANSITION",
                error:
                  "Transição não permitida pela trilha: não é possível retroceder ou pular uma etapa obrigatória.",
              },
              { status: 400 }
            );
          }

          const tiposPermitidos = getTiposConclusaoForOption({
            tiposConclusao: tiposConclusaoModelo,
            tiposConclusaoSubstatus: tiposConclusaoSubstatusModelo,
            opcao: targetOpt,
            isPersonalizada: trilhaState.isPersonalizada,
          });
          if (tiposPermitidos.length > 0) {
            if (
              typeof statusConclusao !== "string" ||
              !statusConclusao.trim()
            ) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_REQUIRED",
                  error:
                    "Selecione o tipo de conclusão para finalizar esta solicitação.",
                },
                { status: 400 }
              );
            }
            if (!tiposPermitidos.includes(statusConclusao.trim())) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_INVALID",
                  error:
                    "O tipo de conclusão selecionado não é válido para este substatus.",
                },
                { status: 400 }
              );
            }
            updatePayload.statusConclusao = statusConclusao.trim();
          } else {
            updatePayload.statusConclusao = null;
          }

          if (trilhaState.isPersonalizada) {
            updatePayload.statusTicket = targetOpt.statusMacro;
            updatePayload.status = targetOpt.statusMacro;
            updatePayload.substatusId = targetOpt.id;
            updatePayload.substatusNome = targetOpt.nome;
            updatePayload.substatusCor = targetOpt.cor;
            updatePayload.substatusEtapaId = targetEtapa.id;
          } else {
            const nextVal = targetOpt.ticketStatusValue || targetOpt.statusMacro;
            updatePayload.statusTicket = nextVal;
            updatePayload.status = nextVal;
            updatePayload.substatusId = null;
            updatePayload.substatusNome = null;
            updatePayload.substatusCor = null;
            updatePayload.substatusEtapaId = null;
          }

          updatePayload.statusAntesSuspensao = null;
          updatePayload.substatusAntesSuspensao = null;
        }
        // Caso 4: Fallback global 'concluído' (quando trilha personalizada não definiu etapa concluído)
        else if (
          normGlobalTarget === "concluído" &&
          trilhaState.canReachGlobalConcluido
        ) {
          if (hasTiposConclusao) {
            if (
              typeof statusConclusao !== "string" ||
              !statusConclusao.trim()
            ) {
              return NextResponse.json(
                {
                  code: "CONCLUSAO_REQUIRED",
                  error:
                    "Selecione o tipo de conclusão para finalizar esta solicitação.",
                },
                { status: 400 }
              );
            }
            updatePayload.statusConclusao = statusConclusao.trim();
          } else {
            updatePayload.statusConclusao = null;
          }

          updatePayload.statusTicket = "concluído";
          updatePayload.status = "concluído";
          updatePayload.substatusId = null;
          updatePayload.substatusNome = null;
          updatePayload.substatusCor = null;
          updatePayload.substatusEtapaId = null;
          updatePayload.statusAntesSuspensao = null;
          updatePayload.substatusAntesSuspensao = null;
        } else {
          return NextResponse.json(
            {
              code: "INVALID_TRANSITION",
              error:
                "Status ou substatus inválido para a trilha configurada nesta solicitação.",
            },
            { status: 400 }
          );
        }
      }
    }

    if (
      statusConclusao !== undefined &&
      updatePayload.statusConclusao === undefined
    ) {
      updatePayload.statusConclusao =
        typeof statusConclusao === "string" && statusConclusao.trim()
          ? statusConclusao.trim()
          : null;
    }

    await ticketRef.update(updatePayload);

    await auditLog("ticket_tratativa_atualizada", {
      ip,
      atualizadoPorUid: uid,
      ticketId,
      assumirTratativa: Boolean(assumirTratativa),
      statusTicket: updatePayload.statusTicket,
      substatusId: updatePayload.substatusId ?? null,
      substatusNome: updatePayload.substatusNome ?? null,
      editouNotas: typeof blocoNotasInterno === "string",
    });

    return NextResponse.json({
      success: true,
      ultimaAtualizacao: agora.toDate().toISOString(),
      tratadoPorUid: updatePayload.tratadoPorUid,
      tratadoPorNome: updatePayload.tratadoPorNome,
      statusTicket: updatePayload.statusTicket,
      substatusId: updatePayload.substatusId,
      substatusNome: updatePayload.substatusNome,
      substatusCor: updatePayload.substatusCor,
      substatusEtapaId: updatePayload.substatusEtapaId,
      statusAntesSuspensao: updatePayload.statusAntesSuspensao,
      substatusAntesSuspensao: updatePayload.substatusAntesSuspensao,
      statusConclusao: updatePayload.statusConclusao,
    });
  } catch (error) {
    console.error("[TICKET_DETALHE_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as alterações da tratativa.",
      },
      { status: 500 }
    );
  }
}
