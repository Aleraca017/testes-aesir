import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const TIPOS_VALIDOS = ["5x2", "12x36"];
const DIAS_SEMANA_VALIDOS = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"];

function sanitizeDiasHomeOffice(dias, tipo) {
  if (tipo === "12x36") return [];
  if (!Array.isArray(dias)) return [];
  return dias
    .map((d) => (typeof d === "string" ? d.trim().toLowerCase() : ""))
    .filter((d) => DIAS_SEMANA_VALIDOS.includes(d));
}

function parseDateInputToTimestamp(val, isEndOfDay = false) {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;

  if (trimmed.includes("T")) {
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
  }

  const parts = trimmed.split("-");
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const d = isEndOfDay
      ? new Date(year, month, day, 23, 59, 59, 999)
      : new Date(year, month, day, 0, 0, 0, 0);
    return isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
  }

  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : Timestamp.fromDate(d);
}

function sanitizeUsuarios(usuarios) {
  if (!Array.isArray(usuarios)) return [];
  const valid = usuarios
    .map((u) => (typeof u === "string" ? u.trim() : ""))
    .filter((u) => u.length > 0);
  return Array.from(new Set(valid));
}

async function encontrarConflitosEscalaAtiva(uids, ignoreEscalaId = null) {
  if (!Array.isArray(uids) || uids.length === 0) return [];

  const conflitosMap = new Map();
  const chunkSize = 30;

  for (let i = 0; i < uids.length; i += chunkSize) {
    const chunk = uids.slice(i, i + chunkSize);
    const snap = await adminDb
      .collection("escalas")
      .where("usuarios", "array-contains-any", chunk)
      .get();

    snap.forEach((doc) => {
      if (ignoreEscalaId && doc.id === ignoreEscalaId) return;
      const data = doc.data() || {};
      const escalaNome = data.nome || "Outra escala";
      const escalaUsuarios = Array.isArray(data.usuarios) ? data.usuarios : [];

      for (const uid of chunk) {
        if (escalaUsuarios.includes(uid) && !conflitosMap.has(uid)) {
          conflitosMap.set(uid, escalaNome);
        }
      }
    });
  }

  if (conflitosMap.size === 0) return [];

  const conflictUids = Array.from(conflitosMap.keys());
  const userSnaps = await Promise.all(
    conflictUids.map((uid) => adminDb.collection("usuarios").doc(uid).get())
  );

  return conflictUids.map((uid, idx) => {
    const uSnap = userSnaps[idx];
    const nome = uSnap?.exists ? uSnap.data()?.nome || uid : uid;
    return {
      uid,
      nome,
      escalaNome: conflitosMap.get(uid),
    };
  });
}

function usuarioPertenceDiretoria(userData, diretoriaId, diretoriaNome) {
  if (!userData) return false;
  if (diretoriaId && userData.diretoriaId === diretoriaId) return true;
  const targetNome = (diretoriaNome || "").trim().toLowerCase();
  if (!targetNome) return false;
  const userDirNome = (userData.diretoriaNome || userData.diretoria || "")
    .trim()
    .toLowerCase();
  return Boolean(userDirNome && userDirNome === targetNome);
}

async function salvarTrocaComUsuarios({
  trocaComPorUsuario,
  usuariosDaEscala,
  diretoriaId,
  diretoriaNome,
  agora,
}) {
  if (
    !trocaComPorUsuario ||
    typeof trocaComPorUsuario !== "object" ||
    Array.isArray(trocaComPorUsuario) ||
    !Array.isArray(usuariosDaEscala) ||
    usuariosDaEscala.length === 0
  ) {
    return;
  }

  const usuariosSet = new Set(usuariosDaEscala);
  const usuariosSnap = await adminDb.collection("usuarios").get();
  const usuariosDataMap = new Map();
  usuariosSnap.forEach((doc) => {
    usuariosDataMap.set(doc.id, doc.data() || {});
  });

  const batch = adminDb.batch();
  let hasWrites = false;

  for (const uid of usuariosDaEscala) {
    if (!Object.prototype.hasOwnProperty.call(trocaComPorUsuario, uid)) continue;
    if (!usuariosDataMap.has(uid)) continue;

    const rawLista = trocaComPorUsuario[uid];
    if (!Array.isArray(rawLista)) continue;

    const novoTrocaCom = {};
    for (const colegaUidRaw of rawLista) {
      const colegaUid =
        typeof colegaUidRaw === "string" ? colegaUidRaw.trim() : "";
      if (!colegaUid || colegaUid === uid) continue;
      if (usuariosSet.has(colegaUid)) continue;

      const colegaData = usuariosDataMap.get(colegaUid);
      if (!colegaData) continue;
      if (!usuarioPertenceDiretoria(colegaData, diretoriaId, diretoriaNome)) {
        continue;
      }

      novoTrocaCom[colegaUid] = true;
    }

    const userRef = adminDb.collection("usuarios").doc(uid);
    batch.set(
      userRef,
      { trocaCom: novoTrocaCom, atualizadoEm: agora },
      { mergeFields: ["trocaCom", "atualizadoEm"] }
    );
    hasWrites = true;
  }

  if (hasWrites) {
    await batch.commit();
  }
}

// GET /api/gerencia/escalas -> Lista escalas, diretorias e usuários disponíveis
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-escalas", request });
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

    const [escalasSnap, diretoriasSnap, usuariosSnap] = await Promise.all([
      adminDb.collection("escalas").get(),
      adminDb.collection("diretorias").get(),
      adminDb.collection("usuarios").get(),
    ]);

    const diretorias = [];
    const diretoriasMap = new Map();
    diretoriasSnap.forEach((doc) => {
      const data = doc.data();
      const obj = { id: doc.id, nome: data.nome || "Diretoria sem nome" };
      diretorias.push(obj);
      diretoriasMap.set(doc.id, obj.nome);
    });
    diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    const usuarios = [];
    const usuariosMap = new Map();
    usuariosSnap.forEach((doc) => {
      const data = doc.data();
      const obj = {
        uid: doc.id,
        nome: data.nome || "Sem nome",
        email: data.email || "",
        cargo: data.cargo || "",
        diretoriaId: data.diretoriaId || "",
        diretoria: data.diretoriaNome || data.diretoria || "",
        diretoriaNome: data.diretoriaNome || data.diretoria || "",
        tipo: data.tipo || "interno",
        trocaCom:
          data.trocaCom &&
          typeof data.trocaCom === "object" &&
          !Array.isArray(data.trocaCom)
            ? data.trocaCom
            : {},
      };
      usuarios.push(obj);
      usuariosMap.set(doc.id, obj);
    });
    usuarios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    const escalas = [];
    escalasSnap.forEach((doc) => {
      const data = doc.data();
      const uidsAtivos = Array.isArray(data.usuarios) ? data.usuarios : [];

      const vinculos = (Array.isArray(data.vinculos) ? data.vinculos : []).map(
        (v) => ({
          uid: v?.uid || "",
          usuarioNome: usuariosMap.get(v?.uid)?.nome || "Usuário",
          dataInicioVinculo: v?.dataInicioVinculo?.toDate
            ? v.dataInicioVinculo.toDate().toISOString()
            : typeof v?.dataInicioVinculo === "string"
            ? v.dataInicioVinculo
            : null,
          dataFimVinculo: v?.dataFimVinculo?.toDate
            ? v.dataFimVinculo.toDate().toISOString()
            : typeof v?.dataFimVinculo === "string"
            ? v.dataFimVinculo
            : null,
        })
      );

      const usuariosDetalhes = uidsAtivos.map((uid) => {
        const u = usuariosMap.get(uid);
        const userVinculos = vinculos.filter((v) => v.uid === uid);
        const activeVinculo =
          userVinculos.find((v) => {
            if (!v.dataFimVinculo) return true;
            try {
              return new Date(v.dataFimVinculo).getTime() > Date.now();
            } catch {
              return false;
            }
          }) ||
          userVinculos[userVinculos.length - 1] ||
          null;

        return {
          uid,
          nome: u?.nome || "Usuário não localizado",
          email: u?.email || "",
          cargo: u?.cargo || "",
          dataInicioVinculo: activeVinculo?.dataInicioVinculo || null,
          dataFimVinculo: activeVinculo?.dataFimVinculo || null,
        };
      });

      const todosUsuarios = Array.isArray(data.todosUsuarios)
        ? data.todosUsuarios
        : [];

      escalas.push({
        id: doc.id,
        nome: data.nome || "",
        diretoriaId: data.diretoriaId || "",
        diretoria:
          data.diretoria || diretoriasMap.get(data.diretoriaId) || "Não definida",
        tipo: TIPOS_VALIDOS.includes(data.tipo) ? data.tipo : "5x2",
        dataInicio: data.dataInicio || null,
        diasHomeOffice: Array.isArray(data.diasHomeOffice)
          ? data.diasHomeOffice
          : [],
        entrada: data.entrada || "",
        saida: data.saida || "",
        usuarios: uidsAtivos,
        usuariosDetalhes,
        vinculos,
        todosUsuarios,
        criadoEm: data.criadoEm?.toDate
          ? data.criadoEm.toDate().toISOString()
          : null,
        atualizadoEm: data.atualizadoEm?.toDate
          ? data.atualizadoEm.toDate().toISOString()
          : null,
      });
    });

    escalas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return NextResponse.json({
      escalas,
      diretorias,
      usuarios,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_ESCALAS_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar escalas e dados auxiliares.",
      },
      { status: 500 }
    );
  }
}

// POST /api/gerencia/escalas -> Cadastra nova escala
export async function POST(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-escalas",
      acao: "gerenciar_escalas",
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

    const body = await request.json();
    const {
      diretoriaId,
      nome,
      tipo,
      dataInicio,
      diasHomeOffice,
      entrada,
      saida,
      usuarios,
      vinculos,
      trocaComPorUsuario,
    } = body ?? {};

    if (typeof nome !== "string" || !nome.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Nome obrigatório",
          error: "Informe o nome da escala de trabalho.",
        },
        { status: 400 }
      );
    }

    if (typeof diretoriaId !== "string" || !diretoriaId.trim()) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Diretoria obrigatória",
          error: "Selecione a diretoria vinculada a esta escala.",
        },
        { status: 400 }
      );
    }

    const normalizedTipo = TIPOS_VALIDOS.includes(tipo) ? tipo : "5x2";

    if (normalizedTipo === "12x36" && (!dataInicio || typeof dataInicio !== "string" || !dataInicio.trim())) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          title: "Data de início obrigatória",
          error: "Para escalas do tipo 12x36, informe a data de início da escala.",
        },
        { status: 400 }
      );
    }

    // Busca o nome da diretoria
    const dirSnap = await adminDb
      .collection("diretorias")
      .doc(diretoriaId.trim())
      .get();
    const diretoriaNome = dirSnap.exists && dirSnap.data()?.nome
      ? dirSnap.data().nome.trim()
      : "Diretoria";

    // 12x36 não contempla Home Office; forçado a []
    const sanitizedDiasHO = sanitizeDiasHomeOffice(diasHomeOffice, normalizedTipo);
    const sanitizedUsuarios = sanitizeUsuarios(usuarios);

    const conflitos = await encontrarConflitosEscalaAtiva(sanitizedUsuarios);
    if (conflitos.length > 0) {
      const detalhes = conflitos
        .map((c) => `${c.nome} (${c.escalaNome})`)
        .join(", ");
      return NextResponse.json(
        {
          code: "CONFLICT",
          title: "Colaborador já vinculado a outra escala",
          error: `Cada usuário pode estar ativo em apenas uma escala. Remova da escala anterior antes de vincular: ${detalhes}.`,
        },
        { status: 409 }
      );
    }

    const agora = Timestamp.now();

    // Mapeia configurações de vínculos enviadas pelo cliente (início e término futuro/opcional)
    const vinculosInputMap = new Map();
    if (Array.isArray(vinculos)) {
      for (const v of vinculos) {
        if (v?.uid && typeof v.uid === "string") {
          vinculosInputMap.set(v.uid.trim(), {
            dataInicioVinculo: v.dataInicioVinculo,
            dataFimVinculo: v.dataFimVinculo,
          });
        }
      }
    }

    // Cria os vínculos iniciais para os usuários selecionados
    const vinculosIniciais = sanitizedUsuarios.map((uid) => {
      const vConfig = vinculosInputMap.get(uid);
      const parsedInicio = vConfig?.dataInicioVinculo
        ? parseDateInputToTimestamp(vConfig.dataInicioVinculo, false)
        : null;
      const parsedFim = vConfig?.dataFimVinculo
        ? parseDateInputToTimestamp(vConfig.dataFimVinculo, true)
        : null;

      return {
        uid,
        dataInicioVinculo: parsedInicio || agora,
        dataFimVinculo: parsedFim,
      };
    });

    const docData = {
      diretoria: diretoriaNome,
      diretoriaId: diretoriaId.trim(),
      nome: nome.trim(),
      tipo: normalizedTipo,
      dataInicio: normalizedTipo === "12x36" ? dataInicio.trim() : null,
      diasHomeOffice: sanitizedDiasHO,
      entrada: typeof entrada === "string" ? entrada.trim() : "",
      saida: typeof saida === "string" ? saida.trim() : "",
      usuarios: sanitizedUsuarios,
      vinculos: vinculosIniciais,
      todosUsuarios: [...sanitizedUsuarios],
      criadoEm: agora,
      atualizadoEm: agora,
    };

    const docRef = await adminDb.collection("escalas").add(docData);

    if (normalizedTipo === "12x36") {
      await salvarTrocaComUsuarios({
        trocaComPorUsuario,
        usuariosDaEscala: sanitizedUsuarios,
        diretoriaId: diretoriaId.trim(),
        diretoriaNome,
        agora,
      });
    }

    await auditLog("escala_criada", {
      ip,
      criadoPorUid: auth.access.uid,
      escalaId: docRef.id,
      nome: docData.nome,
      diretoria: docData.diretoria,
      tipo: docData.tipo,
      qtdUsuarios: sanitizedUsuarios.length,
    });

    return NextResponse.json(
      {
        success: true,
        escala: {
          id: docRef.id,
          ...docData,
          criadoEm: agora.toDate().toISOString(),
          atualizadoEm: agora.toDate().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[GERENCIA_ESCALAS_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao cadastrar escala",
        error: "Não foi possível cadastrar a nova escala.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/escalas -> Atualiza escala existente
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
      rota: "gerencia-escalas",
      acao: "gerenciar_escalas",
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

    const body = await request.json();
    const {
      id,
      diretoriaId,
      nome,
      tipo,
      dataInicio,
      diasHomeOffice,
      entrada,
      saida,
      usuarios,
      vinculos,
      trocaComPorUsuario,
    } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador da escala obrigatório." },
        { status: 400 }
      );
    }

    const docRef = adminDb.collection("escalas").doc(id.trim());
    const existingSnap = await docRef.get();
    if (!existingSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Escala não encontrada no sistema." },
        { status: 404 }
      );
    }

    const existingData = existingSnap.data() || {};
    const agora = Timestamp.now();

    let diretoriaNome = existingData.diretoria;
    if (typeof diretoriaId === "string" && diretoriaId.trim()) {
      const dirSnap = await adminDb
        .collection("diretorias")
        .doc(diretoriaId.trim())
        .get();
      if (dirSnap.exists && dirSnap.data()?.nome) {
        diretoriaNome = dirSnap.data().nome.trim();
      }
    }

    const normalizedTipo = TIPOS_VALIDOS.includes(tipo)
      ? tipo
      : existingData.tipo || "5x2";

    // Atualização de Usuários, Vínculos e Histórico (todosUsuarios)
    let novosUsuarios = existingData.usuarios || [];
    let novosVinculos = Array.isArray(existingData.vinculos)
      ? [...existingData.vinculos]
      : [];
    let novosTodosUsuarios = Array.isArray(existingData.todosUsuarios)
      ? [...existingData.todosUsuarios]
      : [];

    if (Array.isArray(usuarios)) {
      novosUsuarios = sanitizeUsuarios(usuarios);

      const conflitos = await encontrarConflitosEscalaAtiva(
        novosUsuarios,
        id.trim()
      );
      if (conflitos.length > 0) {
        const detalhes = conflitos
          .map((c) => `${c.nome} (${c.escalaNome})`)
          .join(", ");
        return NextResponse.json(
          {
            code: "CONFLICT",
            title: "Colaborador já vinculado a outra escala",
            error: `Cada usuário pode estar ativo em apenas uma escala. Remova da escala anterior antes de vincular: ${detalhes}.`,
          },
          { status: 409 }
        );
      }

      const prevUsuariosSet = new Set(existingData.usuarios || []);
      const novosUsuariosSet = new Set(novosUsuarios);

      const vinculosInputMap = new Map();
      if (Array.isArray(vinculos)) {
        for (const v of vinculos) {
          if (v?.uid && typeof v.uid === "string") {
            vinculosInputMap.set(v.uid.trim(), {
              dataInicioVinculo: v.dataInicioVinculo,
              dataFimVinculo: v.dataFimVinculo,
            });
          }
        }
      }

      // 1. Atualiza ou adiciona vínculos para usuários que permanecem ou entram na escala
      for (const uid of novosUsuarios) {
        const inputVinc = vinculosInputMap.get(uid);
        const parsedInicio = inputVinc?.dataInicioVinculo
          ? parseDateInputToTimestamp(inputVinc.dataInicioVinculo, false)
          : null;
        const parsedFim = inputVinc?.dataFimVinculo
          ? parseDateInputToTimestamp(inputVinc.dataFimVinculo, true)
          : null;

        if (prevUsuariosSet.has(uid)) {
          // Localiza o vínculo ativo mais recente deste usuário
          let idxAtivo = -1;
          for (let i = novosVinculos.length - 1; i >= 0; i--) {
            if (novosVinculos[i].uid === uid) {
              const fim = novosVinculos[i].dataFimVinculo;
              const fimDate = fim?.toDate
                ? fim.toDate()
                : fim
                ? new Date(fim)
                : null;
              if (!fimDate || fimDate.getTime() > Date.now()) {
                idxAtivo = i;
                break;
              }
            }
          }

          if (idxAtivo >= 0) {
            novosVinculos[idxAtivo] = {
              ...novosVinculos[idxAtivo],
              ...(parsedInicio ? { dataInicioVinculo: parsedInicio } : {}),
              dataFimVinculo: parsedFim, // atualiza data fim (futura ou null)
            };
          } else {
            novosVinculos.push({
              uid,
              dataInicioVinculo: parsedInicio || agora,
              dataFimVinculo: parsedFim,
            });
          }
        } else {
          // Novo usuário na escala
          novosVinculos.push({
            uid,
            dataInicioVinculo: parsedInicio || agora,
            dataFimVinculo: parsedFim,
          });
        }
      }

      // 2. Encerrar vínculo ativo de colaboradores removidos da escala
      for (const uid of prevUsuariosSet) {
        if (!novosUsuariosSet.has(uid)) {
          novosVinculos = novosVinculos.map((v) => {
            if (v.uid === uid) {
              const fim = v.dataFimVinculo;
              const fimDate = fim?.toDate
                ? fim.toDate()
                : fim
                ? new Date(fim)
                : null;
              if (!fimDate || fimDate.getTime() > Date.now()) {
                return {
                  ...v,
                  dataFimVinculo: agora,
                };
              }
            }
            return v;
          });
        }
      }

      // Histórico cumulativo de todos que já estiveram na escala
      novosTodosUsuarios = Array.from(
        new Set([...novosTodosUsuarios, ...novosUsuarios])
      );
    }

    const updatePayload = {
      ...(typeof nome === "string" && nome.trim() ? { nome: nome.trim() } : {}),
      ...(typeof diretoriaId === "string" && diretoriaId.trim()
        ? { diretoriaId: diretoriaId.trim(), diretoria: diretoriaNome }
        : {}),
      ...(tipo ? { tipo: normalizedTipo } : {}),
      dataInicio:
        normalizedTipo === "12x36"
          ? typeof dataInicio === "string" && dataInicio.trim()
            ? dataInicio.trim()
            : existingData.dataInicio
          : null,
      diasHomeOffice:
        normalizedTipo === "12x36"
          ? []
          : diasHomeOffice !== undefined
          ? sanitizeDiasHomeOffice(diasHomeOffice, normalizedTipo)
          : existingData.diasHomeOffice || [],
      ...(entrada !== undefined ? { entrada: typeof entrada === "string" ? entrada.trim() : "" } : {}),
      ...(saida !== undefined ? { saida: typeof saida === "string" ? saida.trim() : "" } : {}),
      ...(Array.isArray(usuarios)
        ? {
            usuarios: novosUsuarios,
            vinculos: novosVinculos,
            todosUsuarios: novosTodosUsuarios,
          }
        : {}),
      atualizadoEm: agora,
    };

    await docRef.update(updatePayload);

    if (normalizedTipo === "12x36") {
      await salvarTrocaComUsuarios({
        trocaComPorUsuario,
        usuariosDaEscala: novosUsuarios,
        diretoriaId:
          typeof diretoriaId === "string" && diretoriaId.trim()
            ? diretoriaId.trim()
            : existingData.diretoriaId || "",
        diretoriaNome: diretoriaNome || "",
        agora,
      });
    }

    await auditLog("escala_atualizada", {
      ip,
      atualizadoPorUid: auth.access.uid,
      escalaId: id,
      nome: updatePayload.nome || existingData.nome,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_ESCALAS_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao atualizar escala",
        error: "Não foi possível salvar as alterações da escala.",
      },
      { status: 500 }
    );
  }
}

// DELETE /api/gerencia/escalas -> Remove escala
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({
      rota: "gerencia-escalas",
      acao: "gerenciar_escalas",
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

    const body = await request.json();
    const { id } = body ?? {};

    if (!id || typeof id !== "string") {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Identificador da escala obrigatório." },
        { status: 400 }
      );
    }

    await adminDb.collection("escalas").doc(id.trim()).delete();

    await auditLog("escala_removida", {
      ip,
      removidoPorUid: auth.access.uid,
      escalaId: id,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[GERENCIA_ESCALAS_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        title: "Erro ao excluir escala",
        error: "Não foi possível remover a escala selecionada.",
      },
      { status: 500 }
    );
  }
}

