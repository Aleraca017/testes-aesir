import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import {
  normalizeTicketAnalistas,
  buildAnalistasUpdateFields,
} from "@/lib/ticket-analistas";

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

function normalizeText(str) {
  if (typeof str !== "string") return "";
  return str
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// GET /api/tickets/interno/tratativas -> Lista até 20 solicitações do Firestore com filtros aplicados no servidor, ou busca opções de filtros sob demanda
export async function GET(request) {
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

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope")?.trim() || "";

    const uid = auth.access.uid;
    const userSnap = await adminDb.collection("usuarios").doc(uid).get();
    const userData = userSnap.exists ? userSnap.data() || {} : {};

    // Resolve diretoria e UEN do usuário logado
    const userUenId = (userData.uenId || userData.uenID || "").trim();
    let userDiretoriaId = (
      userData.diretoriaId ||
      userData.diretoriaID ||
      ""
    ).trim();
    let userDiretoriaNome = (userData.diretoriaNome || "").trim();

    if ((!userDiretoriaId || !userDiretoriaNome) && userUenId) {
      const uenSnap = await adminDb.collection("uens").doc(userUenId).get();
      if (uenSnap.exists) {
        const uenData = uenSnap.data() || {};
        if (!userDiretoriaId) {
          userDiretoriaId = (
            uenData.diretoriaID ||
            uenData.diretoriaId ||
            ""
          ).trim();
        }
      }
    }

    if (userDiretoriaId && !userDiretoriaNome) {
      const dirSnap = await adminDb
        .collection("diretorias")
        .doc(userDiretoriaId)
        .get();
      if (dirSnap.exists) {
        userDiretoriaNome = (dirSnap.data()?.nome || "").trim();
      }
    }

    // Escopo sob demanda 1: Clientes da coleção 'clientes' filtrados pela diretoria do usuário logado
    if (scope === "clientes") {
      // Busca todas as UENs da diretoria do usuário para também reconhecer clientes cujo vínculo esteja via uenResponsavelId ou via uenId dentro de tiposPermitidos
      const uensDaDiretoriaSet = new Set();
      if (userUenId) uensDaDiretoriaSet.add(userUenId);

      if (userDiretoriaId) {
        const uensSnap = await adminDb.collection("uens").get();
        uensSnap.forEach((doc) => {
          const uData = doc.data() || {};
          const dId = (uData.diretoriaID || uData.diretoriaId || "").trim();
          if (dId === userDiretoriaId) {
            uensDaDiretoriaSet.add(doc.id);
          }
        });
      }

      const clientesSnap = await adminDb.collection("clientes").get();
      const todosClientes = [];
      const clientesFiltradosDiretoria = [];

      clientesSnap.forEach((doc) => {
        const cData = doc.data() || {};
        const cDirId = (
          cData.diretoriaResponsavelId ||
          cData.diretoriaResponsavelID ||
          cData.diretoriaId ||
          cData.diretoriaID ||
          ""
        ).trim();
        const cDirNome = (cData.diretoriaResponsavelNome || "").trim();
        const cUenId = (
          cData.uenResponsavelId ||
          cData.uenResponsavelID ||
          ""
        ).trim();

        const item = {
          id: doc.id,
          nome: cData.nome || "Cliente",
          corSistema: cData.corSistema || "#3b82f6",
          diretoriaResponsavelId: cDirId,
          diretoriaResponsavelNome: cDirNome,
        };

        todosClientes.push(item);

        if (!userDiretoriaId && !userDiretoriaNome) {
          clientesFiltradosDiretoria.push(item);
          return;
        }

        // Verifica se alguma solicitação permitida do cliente aponta para uma UEN da diretoria do usuário
        let temSolicNaUenDaDiretoria = false;
        if (
          cData.tiposPermitidos &&
          typeof cData.tiposPermitidos === "object"
        ) {
          for (const cfg of Object.values(cData.tiposPermitidos)) {
            if (cfg?.uenId && uensDaDiretoriaSet.has(cfg.uenId.trim())) {
              temSolicNaUenDaDiretoria = true;
              break;
            }
          }
        }

        const matchPorId = Boolean(
          userDiretoriaId && cDirId && cDirId === userDiretoriaId
        );
        const matchPorNome = Boolean(
          userDiretoriaNome &&
            cDirNome &&
            normalizeText(cDirNome) === normalizeText(userDiretoriaNome)
        );
        const matchPorUen = Boolean(
          cUenId && uensDaDiretoriaSet.has(cUenId)
        );

        if (matchPorId || matchPorNome || matchPorUen || temSolicNaUenDaDiretoria) {
          clientesFiltradosDiretoria.push(item);
        }
      });

      // Se o usuário é admin ou se nenhum cliente tiver diretoria batendo (ex.: clientes legados), retorna os clientes encontrados para não deixar a lista vazia
      const listaFinal =
        clientesFiltradosDiretoria.length > 0 || !auth.access.isAdmin
          ? clientesFiltradosDiretoria.length > 0
            ? clientesFiltradosDiretoria
            : todosClientes
          : todosClientes;

      listaFinal.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({
        clientes: listaFinal,
        userDiretoriaId: userDiretoriaId || null,
        userDiretoriaNome: userDiretoriaNome || null,
      });
    }

    // Escopo sob demanda 2: Categorias (config_solicitacoes)
    if (scope === "categorias") {
      const solicSnap = await adminDb.collection("config_solicitacoes").get();
      const categorias = [];
      solicSnap.forEach((doc) => {
        const sData = doc.data() || {};
        if (sData.nome) {
          categorias.push({
            id: doc.id,
            nome: sData.nome.trim(),
          });
        }
      });
      categorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ categorias });
    }

    // Escopo sob demanda 3: Analistas (usuarios internos)
    if (scope === "analistas") {
      const usersSnap = await adminDb.collection("usuarios").get();
      const analistas = [];
      usersSnap.forEach((doc) => {
        const uData = doc.data() || {};
        if (!uData.clienteId && uData.nome) {
          analistas.push({
            uid: doc.id,
            nome: uData.nome.trim(),
          });
        }
      });
      analistas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return NextResponse.json({ analistas });
    }

    // Parâmetros de filtro enviados para consulta no banco
    const filtroClienteId = searchParams.get("clienteId")?.trim() || "";
    const filtroCategoria = searchParams.get("categoria")?.trim() || "";
    const filtroCidade = searchParams.get("cidade")?.trim() || "";
    const filtroTratadoPor = searchParams.get("tratadoPor")?.trim() || "";
    const filtroStatus = searchParams.get("status")?.trim() || "";
    const filtroDataInicio = searchParams.get("dataInicio")?.trim() || "";
    const filtroDataFim = searchParams.get("dataFim")?.trim() || "";
    const filtroSearch = searchParams.get("q")?.trim() || "";
    const maxLimit = Math.min(
      parseInt(searchParams.get("limit") || "20", 10) || 20,
      20
    );

    // Monta query no Firestore aplicando cláusulas diretas quando possível (sem exigir índice composto múltiplo que falharia sem criação manual no console)
    let ticketsQuery = adminDb.collection("tickets");

    if (filtroClienteId) {
      ticketsQuery = ticketsQuery.where("clienteId", "==", filtroClienteId);
    } else if (userDiretoriaId && !auth.access.isAdmin) {
      ticketsQuery = ticketsQuery.where("diretoriaId", "==", userDiretoriaId);
    }

    let ticketsSnap = await ticketsQuery.get();

    // Fallback caso tickets antigos ainda não possuam diretoriaId gravado no documento
    if (
      ticketsSnap.empty &&
      !filtroClienteId &&
      userDiretoriaId &&
      !auth.access.isAdmin
    ) {
      ticketsSnap = await adminDb.collection("tickets").get();
    }

    const tickets = [];
    const dtInicioObj = filtroDataInicio
      ? new Date(`${filtroDataInicio}T00:00:00`)
      : null;
    const dtFimObj = filtroDataFim
      ? new Date(`${filtroDataFim}T23:59:59.999`)
      : null;

    ticketsSnap.forEach((doc) => {
      const data = doc.data() || {};

      if (
        userDiretoriaId &&
        !auth.access.isAdmin &&
        data.diretoriaId &&
        data.diretoriaId !== userDiretoriaId
      ) {
        return;
      }

      if (filtroClienteId && data.clienteId !== filtroClienteId) {
        return;
      }

      const rawCidade = data.cidade || data.estadoCidade?.cidade || "";
      const rawUf = data.uf || data.estadoCidade?.uf || "";
      const cidade = typeof rawCidade === "string" ? rawCidade.trim() : "";
      const uf = typeof rawUf === "string" ? rawUf.trim().toUpperCase() : "";
      const cidadeUf =
        cidade && uf ? `${cidade} - ${uf}` : cidade || uf || "-";

      const dataAberturaIso =
        toIsoStringOrNull(data.dataAbertura) ||
        toIsoStringOrNull(data.criadoEm);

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

      const rawSubstatusNome =
        typeof data.substatusNome === "string" && data.substatusNome.trim()
          ? data.substatusNome.trim()
          : "";
      const rawSubstatusCor =
        typeof data.substatusCor === "string" && data.substatusCor.trim()
          ? data.substatusCor.trim()
          : "";

      const normSt = normalizeText(rawStatusTicket);
      const baseDisplay =
        normSt === "suspenso" || normSt.includes("cancelad")
          ? rawStatusTicket
          : rawSubstatusNome || rawStatusTicket || "pendente";
      const statusDisplay = rawStatusConclusao
        ? `${baseDisplay} - ${rawStatusConclusao}`
        : baseDisplay;

      const analistas = normalizeTicketAnalistas(data);
      const analistasFields = buildAnalistasUpdateFields(analistas);

      const categoriaTicket = (
        data.solicitacaoNome ||
        data.categoria ||
        "Geral"
      ).trim();

      // Filtro de Categoria
      if (
        filtroCategoria &&
        normalizeText(categoriaTicket) !== normalizeText(filtroCategoria) &&
        data.solicitacaoId !== filtroCategoria
      ) {
        return;
      }

      // Filtro de Cidade
      if (filtroCidade) {
        if (filtroCidade === "-") {
          if (cidadeUf !== "-") return;
        } else if (normalizeText(cidadeUf) !== normalizeText(filtroCidade)) {
          return;
        }
      }

      // Filtro de Tratado por
      if (filtroTratadoPor) {
        if (filtroTratadoPor === "__nenhum__") {
          if (analistas.length > 0) return;
        } else {
          const filtroNorm = normalizeText(filtroTratadoPor);
          const matchAnalista = analistas.some(
            (a) =>
              normalizeText(a.nome) === filtroNorm ||
              a.uid === filtroTratadoPor
          );
          if (!matchAnalista) return;
        }
      }

      // Filtro de Status
      if (filtroStatus) {
        if (
          normalizeText(statusDisplay) !== normalizeText(filtroStatus) &&
          normalizeText(rawStatusTicket) !== normalizeText(filtroStatus) &&
          normalizeText(rawSubstatusNome) !== normalizeText(filtroStatus)
        ) {
          return;
        }
      }

      // Filtro de Período (Data Início e Data Fim)
      if (dtInicioObj || dtFimObj) {
        if (!dataAberturaIso) return;
        const dtTicket = new Date(dataAberturaIso);
        if (isNaN(dtTicket.getTime())) return;
        if (dtInicioObj && dtTicket < dtInicioObj) return;
        if (dtFimObj && dtTicket > dtFimObj) return;
      }

      // Filtro de Busca Textual (q)
      if (filtroSearch) {
        const qNorm = normalizeText(filtroSearch);
        const matchId = normalizeText(doc.id).includes(qNorm);
        const matchProt = normalizeText(data.protocolo || "").includes(qNorm);
        const matchTitulo = normalizeText(data.titulo || "").includes(qNorm);
        const matchCliente = normalizeText(data.clienteNome || "").includes(
          qNorm
        );
        const matchCat = normalizeText(categoriaTicket).includes(qNorm);
        const matchCid = normalizeText(cidadeUf).includes(qNorm);

        if (
          !matchId &&
          !matchProt &&
          !matchTitulo &&
          !matchCliente &&
          !matchCat &&
          !matchCid
        ) {
          return;
        }
      }

      tickets.push({
        id: doc.id,
        protocolo: data.protocolo || doc.id.slice(0, 8).toUpperCase(),
        titulo: data.titulo || "",
        clienteId: data.clienteId || "",
        clienteNome: data.clienteNome || "Cliente não informado",
        clienteCor: data.clienteCor || "#3b82f6",
        timeCliente: data.timeCliente || "",
        solicitacaoId: data.solicitacaoId || "",
        solicitacaoNome: categoriaTicket,
        categoria: categoriaTicket,
        cidade,
        uf,
        cidadeUf,
        ...analistasFields,
        dataAbertura: dataAberturaIso,
        ultimaAtualizacao: ultimaAtualizacaoIso,
        statusTicket: rawStatusTicket,
        substatusId: data.substatusId || null,
        substatusNome: rawSubstatusNome || null,
        substatusCor: rawSubstatusCor || null,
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
      });
    });

    tickets.sort((a, b) => {
      const dA = a.dataAbertura ? new Date(a.dataAbertura).getTime() : 0;
      const dB = b.dataAbertura ? new Date(b.dataAbertura).getTime() : 0;
      return dB - dA;
    });

    // Limita o retorno a no máximo 20 solicitações conforme solicitado
    const limitedTickets = tickets.slice(0, maxLimit);

    return NextResponse.json({
      tickets: limitedTickets,
      totalEncontrados: tickets.length,
      limiteRetorno: maxLimit,
      usuario: {
        uid,
        nome: userData.nome || "",
        diretoriaId: userDiretoriaId || null,
        diretoriaNome: userDiretoriaNome || null,
        isAdmin: auth.access.isAdmin,
      },
    });
  } catch (error) {
    console.error("[TICKETS_TRATATIVAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao listar solicitações para tratativa.",
      },
      { status: 500 }
    );
  }
}
