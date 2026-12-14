import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import {
  toPositiveInt,
  toTrimmedString,
  validateEmailAddress,
} from "@/lib/sindicancia-nova";

const ROTA_PERMISSAO = "inteligencia-sindicancia-nova";
const CONFIG_COLLECTION = "config_sindicancias";
const MAX_SOLICITANTES_POR_CLIENTE = 500;

function getSolicitantesDocId(cliId) {
  return `solicitantes_cli_${cliId}`;
}

function serializeSolicitante(item) {
  if (!item || typeof item !== "object") return null;
  const nome = toTrimmedString(item.nome);
  const email = toTrimmedString(item.email).toLowerCase();
  if (!nome || !email) return null;

  const id = toTrimmedString(item.id) || `${email}`;
  let criadoEm = null;
  if (typeof item.criadoEm?.toDate === "function") {
    criadoEm = item.criadoEm.toDate().toISOString();
  } else if (typeof item.criadoEm === "string") {
    criadoEm = item.criadoEm;
  }

  return {
    id,
    nome,
    email,
    criadoEm,
  };
}

function sortSolicitantes(list) {
  return [...list].sort((a, b) => {
    const byName = a.nome.localeCompare(b.nome, "pt-BR");
    if (byName !== 0) return byName;
    return a.email.localeCompare(b.email, "pt-BR");
  });
}

// GET /api/inteligencia/sindicancia/nova/solicitantes?cliId=10
// Consulta sob demanda apenas 1 documento na coleção existente config_sindicancias
export async function GET(request) {
  try {
    const auth = await authorize({
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const cliId = toPositiveInt(searchParams.get("cliId"));

    if (cliId === null) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe um cliente válido para listar os solicitantes.",
        },
        { status: 400 }
      );
    }

    const snap = await adminDb
      .collection(CONFIG_COLLECTION)
      .doc(getSolicitantesDocId(cliId))
      .get();

    const rawList = snap.exists ? snap.data()?.solicitantes : [];
    const solicitantes = sortSolicitantes(
      (Array.isArray(rawList) ? rawList : [])
        .map(serializeSolicitante)
        .filter(Boolean)
    );

    return NextResponse.json({
      cliId,
      solicitantes,
      total: solicitantes.length,
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_NOVA_SOLICITANTES_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar os solicitantes deste cliente.",
      },
      { status: 500 }
    );
  }
}

// POST /api/inteligencia/sindicancia/nova/solicitantes -> Cadastra um solicitante vinculado ao cliId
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
      rota: ROTA_PERMISSAO,
      request,
    });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Payload inválido." },
        { status: 400 }
      );
    }

    const cliId = toPositiveInt(body.cliId);
    if (cliId === null) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Selecione um cliente antes de cadastrar um solicitante.",
        },
        { status: 400 }
      );
    }

    const clienteNome = toTrimmedString(body.clienteNome).slice(0, 160);
    const nome = toTrimmedString(body.nome).replace(/\s+/g, " ").slice(0, 120);
    if (nome.length < 2) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Informe o nome do solicitante com pelo menos 2 caracteres.",
        },
        { status: 400 }
      );
    }

    const emailCheck = validateEmailAddress(body.email);
    if (!emailCheck.ok) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: emailCheck.error,
        },
        { status: 400 }
      );
    }

    const uid = auth.access.uid;
    const docRef = adminDb
      .collection(CONFIG_COLLECTION)
      .doc(getSolicitantesDocId(cliId));
    const userRef = adminDb.collection("usuarios").doc(uid);

    const txResult = await adminDb.runTransaction(async (tx) => {
      const [docSnap, userSnap] = await Promise.all([
        tx.get(docRef),
        tx.get(userRef),
      ]);

      const existingData = docSnap.exists ? docSnap.data() || {} : {};
      const currentList = Array.isArray(existingData.solicitantes)
        ? existingData.solicitantes
        : [];

      const duplicate = currentList.find(
        (item) =>
          toTrimmedString(item?.email).toLowerCase() === emailCheck.value
      );
      if (duplicate) {
        return {
          ok: false,
          status: 409,
          payload: {
            code: "ALREADY_EXISTS",
            error: `Já existe um solicitante cadastrado com o e-mail ${emailCheck.value} para este cliente.`,
            solicitante: serializeSolicitante(duplicate),
          },
        };
      }

      if (currentList.length >= MAX_SOLICITANTES_POR_CLIENTE) {
        return {
          ok: false,
          status: 400,
          payload: {
            code: "LIMIT_EXCEEDED",
            error:
              "Limite máximo de solicitantes cadastrados para este cliente foi atingido.",
          },
        };
      }

      const userData = userSnap.exists ? userSnap.data() || {} : {};
      const criadoPorNome =
        toTrimmedString(userData.nome) ||
        toTrimmedString(userData.email) ||
        "Usuário";

      const agora = Timestamp.now();
      const novoRegistro = {
        id: randomUUID(),
        nome,
        email: emailCheck.value,
        criadoPorUid: uid,
        criadoPorNome,
        criadoEm: agora,
      };

      const nextStored = [...currentList, novoRegistro];

      tx.set(
        docRef,
        {
          cliId,
          ...(clienteNome ? { clienteNome } : {}),
          solicitantes: nextStored,
          atualizadoEm: agora,
          atualizadoPorUid: uid,
        },
        { merge: true }
      );

      return {
        ok: true,
        solicitante: serializeSolicitante(novoRegistro),
        solicitantes: sortSolicitantes(
          nextStored.map(serializeSolicitante).filter(Boolean)
        ),
      };
    });

    if (!txResult.ok) {
      return NextResponse.json(txResult.payload, { status: txResult.status });
    }

    await auditLog("sindicancia_solicitante_criado", {
      ip,
      criadoPorUid: uid,
      cliId,
      solicitanteId: txResult.solicitante.id,
    });

    return NextResponse.json(
      {
        success: true,
        solicitante: txResult.solicitante,
        solicitantes: txResult.solicitantes,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "[SINDICANCIA_NOVA_SOLICITANTES_POST]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível cadastrar o solicitante.",
      },
      { status: 500 }
    );
  }
}
