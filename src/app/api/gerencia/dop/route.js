import { NextResponse } from "next/server";
import { adminDb, centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";

const POSTOS_VALIDOS = ["Alfa", "Bravo", "Charlie"];

function normalizePosto(val) {
  if (!val || typeof val !== "string") return null;
  const lower = val.trim().toLowerCase();
  if (lower === "alfa") return "Alfa";
  if (lower === "bravo") return "Bravo";
  if (lower === "charlie") return "Charlie";
  return null;
}

function isDopString(val) {
  if (!val || typeof val !== "string") return false;
  return val.trim().toUpperCase() === "DOP";
}

// GET /api/gerencia/dop
// Carrega:
// 1. Funcionários da DOP (db 'interno', coleção 'usuarios' onde diretoriaNome == 'DOP')
// 2. Clientes da DOP (db 'interno', coleção 'clientes' pertencentes à diretoria DOP)
// 3. Configuração de postos (db 'centrais', coleção 'config_plantao_dop', doc 'cargos_equipe')
// 4. Tipos de atuações (db 'centrais', coleção 'config_plantao_dop', doc 'tipo_atuacoes')
// 5. Plantão atual (db 'centrais', coleção 'plantao_dop', doc 'atual' -> map 'postosAtivos')
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "gerencia-dop", request });
    if (!auth.ok) return auth.response;

    if (!adminDb || !centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error:
            "Serviço de banco de dados ('interno' ou 'centrais') indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const [
      diretoriasSnap,
      uensSnap,
      usuariosSnap,
      clientesSnap,
      cargosEquipeSnap,
      tipoAtuacoesSnap,
      plantaoAtualSnap,
    ] = await Promise.all([
      adminDb.collection("diretorias").get(),
      adminDb.collection("uens").get(),
      adminDb.collection("usuarios").get(),
      adminDb.collection("clientes").get(),
      centraisDb.collection("config_plantao_dop").doc("cargos_equipe").get(),
      centraisDb.collection("config_plantao_dop").doc("tipo_atuacoes").get(),
      centraisDb.collection("plantao_dop").doc("atual").get(),
    ]);

    // 1. Identifica IDs das diretorias com nome "DOP" e UENs vinculadas a elas
    const dopDiretoriaIds = new Set();
    const diretoriasMap = new Map();
    diretoriasSnap.forEach((doc) => {
      const data = doc.data();
      const nome = data.nome || "";
      diretoriasMap.set(doc.id, nome);
      if (isDopString(nome)) {
        dopDiretoriaIds.add(doc.id);
      }
    });

    const dopUenIds = new Set();
    const uensMap = new Map();
    uensSnap.forEach((doc) => {
      const data = doc.data();
      const dirId = data.diretoriaId || data.diretoriaID || "";
      uensMap.set(doc.id, {
        id: doc.id,
        nome: data.nome || "",
        diretoriaId: dirId,
        diretoriaNome: diretoriasMap.get(dirId) || "",
      });
      if (dopDiretoriaIds.has(dirId)) {
        dopUenIds.add(doc.id);
      }
    });

    // 2. Mapeia todos os usuários (para resolver nomes no plantão atual) e filtra os da DOP
    const todosUsuariosMap = new Map();
    const funcionariosDop = [];

    usuariosSnap.forEach((doc) => {
      const data = doc.data();
      const uenInfo = data.uenId ? uensMap.get(data.uenId) : null;
      const resolvedDiretoriaId =
        data.diretoriaId || uenInfo?.diretoriaId || "";
      const resolvedDiretoriaNome =
        data.diretoriaNome ||
        diretoriasMap.get(resolvedDiretoriaId) ||
        uenInfo?.diretoriaNome ||
        "";

      const userObj = {
        uid: doc.id,
        nome: data.nome || data.email || "Colaborador sem nome",
        email: data.email || "",
        cargo: data.cargo || "",
        uenId: data.uenId || null,
        uenNome: data.uenNome || uenInfo?.nome || null,
        diretoriaId: resolvedDiretoriaId || null,
        diretoriaNome: resolvedDiretoriaNome || null,
        avatarUrl: data.avatarUrl || "",
      };

      todosUsuariosMap.set(doc.id, userObj);

      if (
        isDopString(data.diretoriaNome) ||
        isDopString(resolvedDiretoriaNome) ||
        dopDiretoriaIds.has(resolvedDiretoriaId) ||
        (data.uenId && dopUenIds.has(data.uenId))
      ) {
        funcionariosDop.push(userObj);
      }
    });

    funcionariosDop.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    // 3. Filtra os clientes que pertencem à DOP
    const clientesDop = [];
    clientesSnap.forEach((doc) => {
      const data = doc.data();
      const uenInfo = data.uenResponsavelId
        ? uensMap.get(data.uenResponsavelId)
        : null;
      const dirId =
        data.diretoriaResponsavelId || uenInfo?.diretoriaId || "";
      const dirNome =
        data.diretoriaResponsavelNome ||
        diretoriasMap.get(dirId) ||
        uenInfo?.diretoriaNome ||
        "";

      const pertenceDop =
        isDopString(dirNome) ||
        dopDiretoriaIds.has(dirId) ||
        (data.uenResponsavelId && dopUenIds.has(data.uenResponsavelId));

      if (pertenceDop) {
        clientesDop.push({
          id: doc.id,
          nome: data.nome || "Cliente sem nome",
          corSistema: data.corSistema || "#3b82f6",
          uenNome: uenInfo?.nome || data.uenResponsavelNome || "",
          diretoriaNome: dirNome || "DOP",
          selPlantao: Boolean(data.selPlantao),
        });
      }
    });

    clientesDop.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    // 4. Lê cargos_equipe em centrais -> config_plantao_dop/cargos_equipe
    // Formato principal: { [uid]: "Alfa" | "Bravo" | "Charlie" }
    const cargosEquipeRaw = cargosEquipeSnap.exists
      ? cargosEquipeSnap.data() || {}
      : {};
    const cargosEquipe = {};

    for (const [key, val] of Object.entries(cargosEquipeRaw)) {
      if (key === "atualizadoEm" || key === "atualizadoPorUid") continue;
      if (typeof val === "string") {
        const postoNorm = normalizePosto(val);
        if (postoNorm) {
          cargosEquipe[key] = postoNorm;
        }
      } else if (val && typeof val === "object" && typeof val.posto === "string") {
        const postoNorm = normalizePosto(val.posto);
        if (postoNorm) {
          cargosEquipe[key] = postoNorm;
        }
      }
    }

    // 5. Lê tipo_atuacoes em centrais -> config_plantao_dop/tipo_atuacoes
    const tipoAtuacoesData = tipoAtuacoesSnap.exists
      ? tipoAtuacoesSnap.data() || {}
      : {};

    let tiposAtuacao = [];
    if (Array.isArray(tipoAtuacoesData.tipos)) {
      tiposAtuacao = tipoAtuacoesData.tipos;
    } else if (Array.isArray(tipoAtuacoesData.atuacoes)) {
      tiposAtuacao = tipoAtuacoesData.atuacoes;
    } else if (Array.isArray(tipoAtuacoesData.lista)) {
      tiposAtuacao = tipoAtuacoesData.lista;
    } else {
      const firstArr = Object.values(tipoAtuacoesData).find((v) =>
        Array.isArray(v)
      );
      if (firstArr) tiposAtuacao = firstArr;
    }

    tiposAtuacao = tiposAtuacao
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim());

    // 6. Lê plantão atual em centrais -> plantao_dop/atual -> map postosAtivos (alfa, bravo, charlie)
    const plantaoAtualData = plantaoAtualSnap.exists
      ? plantaoAtualSnap.data() || {}
      : {};
    const postosAtivos = plantaoAtualData.postosAtivos || {};

    const resolvePostoAtivo = (rawVal) => {
      if (!rawVal) return null;
      const uid =
        typeof rawVal === "string"
          ? rawVal.trim()
          : typeof rawVal === "object" && rawVal.uid
          ? String(rawVal.uid).trim()
          : "";
      if (!uid) return null;

      const userInfo = todosUsuariosMap.get(uid);
      return {
        uid,
        nome:
          userInfo?.nome ||
          (typeof rawVal === "object" && rawVal.nome ? rawVal.nome : "Usuário não localizado"),
        email: userInfo?.email || "",
        cargo: userInfo?.cargo || "",
        uenNome: userInfo?.uenNome || "",
      };
    };

    const plantaoAtual = {
      alfa: resolvePostoAtivo(postosAtivos.alfa ?? postosAtivos.Alfa),
      bravo: resolvePostoAtivo(postosAtivos.bravo ?? postosAtivos.Bravo),
      charlie: resolvePostoAtivo(postosAtivos.charlie ?? postosAtivos.Charlie),
      atualizadoEm: plantaoAtualData.atualizadoEm?.toDate
        ? plantaoAtualData.atualizadoEm.toDate().toISOString()
        : null,
    };

    return NextResponse.json({
      plantaoAtual,
      funcionariosDop,
      cargosEquipe,
      clientesDop,
      tiposAtuacao,
      minhasPermissoes: auth.access?.acoes || {},
    });
  } catch (error) {
    console.error("[GERENCIA_DOP_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao carregar configurações e plantão da DOP.",
      },
      { status: 500 }
    );
  }
}

// PATCH /api/gerencia/dop
// Suporta as operações:
// - action: "salvar_postos" -> Salva em centrais/config_plantao_dop/cargos_equipe
// - action: "toggle_cliente_plantao" -> Atualiza selPlantao no doc do cliente (db interno)
// - action: "adicionar_tipo_atuacao" | "remover_tipo_atuacao" -> Atualiza array em centrais/config_plantao_dop/tipo_atuacoes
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
      rota: "gerencia-dop",
      acao: "gerenciar_dop",
      strict: true,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb || !centraisDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error:
            "Serviço de banco de dados ('interno' ou 'centrais') indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const { action } = body ?? {};

    // 1. Salvar postos da equipe (Alfa, Bravo, Charlie) em centrais -> config_plantao_dop/cargos_equipe
    if (action === "salvar_postos") {
      const rawCargos = body?.cargosEquipe;
      if (!rawCargos || typeof rawCargos !== "object" || Array.isArray(rawCargos)) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Formato de postos inválido.",
          },
          { status: 400 }
        );
      }

      const sanitizedCargos = {};
      for (const [uid, posto] of Object.entries(rawCargos)) {
        const cleanUid = typeof uid === "string" ? uid.trim() : "";
        const normPosto = normalizePosto(posto);
        if (cleanUid && normPosto && POSTOS_VALIDOS.includes(normPosto)) {
          sanitizedCargos[cleanUid] = normPosto;
        }
      }

      // Substitui o documento cargos_equipe com os pares { [uid]: "Alfa" | "Bravo" | "Charlie" }
      await centraisDb
        .collection("config_plantao_dop")
        .doc("cargos_equipe")
        .set(sanitizedCargos);

      await auditLog("dop_postos_salvos", {
        ip,
        atualizadoPorUid: auth.access.uid,
        totalAlocados: Object.keys(sanitizedCargos).length,
      });

      return NextResponse.json({
        success: true,
        cargosEquipe: sanitizedCargos,
      });
    }

    // 2. Alternar selPlantao no documento do cliente (db interno -> clientes/{clienteId})
    if (action === "toggle_cliente_plantao") {
      const { clienteId, selPlantao } = body ?? {};
      if (!clienteId || typeof clienteId !== "string") {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "ID do cliente é obrigatório." },
          { status: 400 }
        );
      }

      const novoValor = Boolean(selPlantao);
      const clienteRef = adminDb.collection("clientes").doc(clienteId.trim());
      const clienteSnap = await clienteRef.get();

      if (!clienteSnap.exists) {
        return NextResponse.json(
          { code: "NOT_FOUND", error: "Cliente não encontrado." },
          { status: 404 }
        );
      }

      await clienteRef.update({
        selPlantao: novoValor,
        atualizadoEm: Timestamp.now(),
      });

      await auditLog("dop_cliente_plantao_alterado", {
        ip,
        atualizadoPorUid: auth.access.uid,
        clienteId: clienteId.trim(),
        selPlantao: novoValor,
      });

      return NextResponse.json({
        success: true,
        clienteId: clienteId.trim(),
        selPlantao: novoValor,
      });
    }

    // 3. Adicionar ou remover tipo de atuação em centrais -> config_plantao_dop/tipo_atuacoes
    if (
      action === "adicionar_tipo_atuacao" ||
      action === "remover_tipo_atuacao"
    ) {
      const rawTipo = typeof body?.tipo === "string" ? body.tipo.trim() : "";
      if (!rawTipo) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Informe o nome do tipo de atuação.",
          },
          { status: 400 }
        );
      }

      const docRef = centraisDb
        .collection("config_plantao_dop")
        .doc("tipo_atuacoes");
      const snap = await docRef.get();
      const data = snap.exists ? snap.data() || {} : {};

      let listaAtual = [];
      if (Array.isArray(data.tipos)) {
        listaAtual = data.tipos;
      } else if (Array.isArray(data.atuacoes)) {
        listaAtual = data.atuacoes;
      } else if (Array.isArray(data.lista)) {
        listaAtual = data.lista;
      }

      listaAtual = listaAtual
        .filter((t) => typeof t === "string" && t.trim())
        .map((t) => t.trim());

      if (action === "adicionar_tipo_atuacao") {
        const jaExiste = listaAtual.some(
          (t) => t.toLowerCase() === rawTipo.toLowerCase()
        );
        if (jaExiste) {
          return NextResponse.json(
            {
              code: "ALREADY_EXISTS",
              error: "Este tipo de atuação já está cadastrado.",
            },
            { status: 409 }
          );
        }
        listaAtual.push(rawTipo);
        listaAtual.sort((a, b) => a.localeCompare(b, "pt-BR"));
      } else {
        listaAtual = listaAtual.filter((t) => t !== rawTipo);
      }

      await docRef.set({ tipos: listaAtual }, { merge: true });

      await auditLog(
        action === "adicionar_tipo_atuacao"
          ? "dop_tipo_atuacao_adicionado"
          : "dop_tipo_atuacao_removido",
        {
          ip,
          atualizadoPorUid: auth.access.uid,
          tipo: rawTipo,
          totalTipos: listaAtual.length,
        }
      );

      return NextResponse.json({
        success: true,
        tiposAtuacao: listaAtual,
      });
    }

    return NextResponse.json(
      { code: "INVALID_ACTION", error: "Ação não reconhecida." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[GERENCIA_DOP_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar a configuração da DOP.",
      },
      { status: 500 }
    );
  }
}

