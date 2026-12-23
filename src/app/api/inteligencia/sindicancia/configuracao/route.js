import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission } from "@/lib/access";
import { adminDb, FieldValue } from "@/lib/firebase";

const COLLECTION_NAME = "config_sindicancias";
const DOC_ID = "opcoes";
const MAX_PRAZO_DIAS = 36500;
const TARGET_DIRETORIA = "DIPS";
const SCI2_TIMEOUT_MS = 20_000;

function toPositiveInt(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

function extractRawArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
}

function normalizeSci2Analistas(rawList) {
  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    const value = toPositiveInt(item?.value ?? item?.id);
    const label =
      typeof (item?.label ?? item?.nome ?? item?.name) === "string"
        ? (item?.label ?? item?.nome ?? item?.name).trim()
        : "";
    if (value === null || !label || seen.has(value)) continue;
    seen.add(value);
    result.push({ value, label });
  }

  result.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
  return result;
}

const ARRAY_FIELDS = ["tipoEvento"];

function isDipsString(val) {
  if (!val || typeof val !== "string") return false;
  return val.trim().toUpperCase() === TARGET_DIRETORIA;
}

function sanitizeStringArray(value, { uppercase = false } = {}) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const formatted = uppercase ? trimmed.toLocaleUpperCase("pt-BR") : trimmed;
    const key = formatted.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(formatted);
  }

  return result;
}

function sanitizeUidArray(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const uid = item.trim();
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    result.push(uid);
  }

  return result;
}

function buildConfigPayload(data = {}, { uppercase = false } = {}) {
  const payload = {};
  for (const field of ARRAY_FIELDS) {
    payload[field] = sanitizeStringArray(data?.[field], { uppercase });
  }
  return payload;
}

function sanitizePrazoRead(value) {
  if (value === null || value === undefined || value === "") return null;
  const num =
    typeof value === "number" && Number.isFinite(value)
      ? Math.trunc(value)
      : Number.parseInt(String(value).trim(), 10);
  if (!Number.isInteger(num) || num < 0 || num > MAX_PRAZO_DIAS) return null;
  return num;
}

function parsePrazoInput(value) {
  if (value === null || value === undefined || value === "") {
    return { valid: true, value: null };
  }

  let parsed = NaN;
  if (typeof value === "number") {
    if (Number.isInteger(value)) parsed = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) {
      parsed = Number.parseInt(trimmed, 10);
    }
  }

  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_PRAZO_DIAS) {
    return { valid: false, value: null };
  }

  return { valid: true, value: parsed };
}

function getRoutePermission() {
  return (
    getRequiredRoutePermission("/inteligencia/sindicancia/configuracao") ||
    "inteligencia-sindicancia"
  );
}

// GET /api/inteligencia/sindicancia/configuracao -> Lê o documento único de opções
// Com ?scope=clientes, retorna sob demanda apenas os clientes com sindicância contratada
// Com ?scope=analistas, retorna sob demanda os usuários da diretoria DIPS e os analistas selecionados
export async function GET(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco de dados indisponível." },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope");

    if (scope === "analistas-sci2") {
      const baseUrl = (
        process.env.SCI2_BASE_URL_APISCI2 ||
        process.env.SCI2_BASE_URL ||
        ""
      )
        .trim()
        .replace(/\/+$/, "");
      const apiKey = process.env.ALEXANDRE_KEY?.trim();

      if (!baseUrl || !apiKey) {
        return NextResponse.json(
          {
            code: "SERVER_ERROR",
            error:
              "Integração com a API SCI2 não está configurada no servidor.",
          },
          { status: 503 }
        );
      }

      const response = await fetch(`${baseUrl}/sindicancias/analistas`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(SCI2_TIMEOUT_MS),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        return NextResponse.json(
          {
            code: "UPSTREAM_ERROR",
            error:
              data?.message ||
              data?.error ||
              "A API SCI2 retornou um erro ao listar os analistas.",
          },
          { status: 502 }
        );
      }

      const analistasSci2 = normalizeSci2Analistas(extractRawArray(data));
      return NextResponse.json({ analistasSci2 });
    }

    if (scope === "analistas") {
      const [diretoriasSnap, uensSnap, usuariosSnap, configSnap] =
        await Promise.all([
          adminDb.collection("diretorias").select("nome").get(),
          adminDb
            .collection("uens")
            .select("nome", "diretoriaId", "diretoriaID")
            .get(),
          adminDb
            .collection("usuarios")
            .select(
              "nome",
              "email",
              "cargo",
              "ativo",
              "clienteId",
              "role",
              "uenId",
              "uenNome",
              "diretoriaId",
              "diretoriaID",
              "diretoriaNome",
              "diretoria",
              "avatarUrl",
              "sindicanteIdSci2",
              "sindicante"
            )
            .get(),
          adminDb.collection(COLLECTION_NAME).doc(DOC_ID).get(),
        ]);

      const dipsDiretoriaIds = new Set();
      const diretoriasMap = new Map();
      diretoriasSnap.forEach((doc) => {
        const data = doc.data() || {};
        const nome = typeof data.nome === "string" ? data.nome.trim() : "";
        diretoriasMap.set(doc.id, nome);
        if (isDipsString(nome)) {
          dipsDiretoriaIds.add(doc.id);
        }
      });

      const dipsUenIds = new Set();
      const uensMap = new Map();
      uensSnap.forEach((doc) => {
        const data = doc.data() || {};
        const dirId = data.diretoriaId || data.diretoriaID || "";
        uensMap.set(doc.id, {
          nome: typeof data.nome === "string" ? data.nome.trim() : "",
          diretoriaId: dirId,
          diretoriaNome: diretoriasMap.get(dirId) || "",
        });
        if (dipsDiretoriaIds.has(dirId)) {
          dipsUenIds.add(doc.id);
        }
      });

      const usuarios = [];
      usuariosSnap.forEach((doc) => {
        const data = doc.data() || {};
        if (data.ativo === false) return;
        if (data.clienteId || data.role === "cliente") return;

        const uenInfo = data.uenId ? uensMap.get(data.uenId) : null;
        const resolvedDiretoriaId =
          data.diretoriaId || data.diretoriaID || uenInfo?.diretoriaId || "";
        const resolvedDiretoriaNome =
          data.diretoriaNome ||
          data.diretoria ||
          diretoriasMap.get(resolvedDiretoriaId) ||
          uenInfo?.diretoriaNome ||
          "";

        const pertenceDips =
          isDipsString(data.diretoriaNome) ||
          isDipsString(data.diretoria) ||
          isDipsString(resolvedDiretoriaNome) ||
          dipsDiretoriaIds.has(resolvedDiretoriaId) ||
          (data.uenId && dipsUenIds.has(data.uenId));

        if (!pertenceDips) return;

        usuarios.push({
          uid: doc.id,
          nome:
            typeof data.nome === "string" && data.nome.trim()
              ? data.nome.trim()
              : typeof data.email === "string" && data.email.trim()
              ? data.email.trim()
              : "Colaborador sem nome",
          email: typeof data.email === "string" ? data.email.trim() : "",
          cargo: typeof data.cargo === "string" ? data.cargo.trim() : "",
          uenNome:
            typeof data.uenNome === "string" && data.uenNome.trim()
              ? data.uenNome.trim()
              : uenInfo?.nome || "",
          diretoriaNome: resolvedDiretoriaNome || TARGET_DIRETORIA,
          avatarUrl:
            typeof data.avatarUrl === "string" ? data.avatarUrl.trim() : "",
          sindicanteIdSci2: toPositiveInt(data.sindicanteIdSci2),
          sindicante: Boolean(data.sindicante),
        });
      });

      usuarios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      const cfgData = configSnap.exists ? configSnap.data() || {} : {};
      const analistas = sanitizeUidArray(cfgData.analistas);

      return NextResponse.json({ usuarios, analistas });
    }

    if (scope === "clientes") {
      const clientesSnap = await adminDb
        .collection("clientes")
        .where("modulosContratados.sindicancias.ativo", "==", true)
        .select(
          "nome",
          "corSistema",
          "modulosContratados",
          "sci2_cliId",
          "sci2_cliNome"
        )
        .get();

      const clientes = [];
      clientesSnap.forEach((doc) => {
        const data = doc.data() || {};
        clientes.push({
          id: doc.id,
          nome: typeof data.nome === "string" ? data.nome : "",
          corSistema:
            typeof data.corSistema === "string" && data.corSistema.trim()
              ? data.corSistema.trim()
              : "#3b82f6",
          sci2_cliId: Number.isInteger(data.sci2_cliId) ? data.sci2_cliId : null,
          sci2_cliNome:
            typeof data.sci2_cliNome === "string" ? data.sci2_cliNome : "",
          prazo: sanitizePrazoRead(data?.modulosContratados?.sindicancias?.prazo),
        });
      });

      clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

      return NextResponse.json({ clientes });
    }

    const snap = await adminDb.collection(COLLECTION_NAME).doc(DOC_ID).get();
    const data = snap.exists ? snap.data() : {};
    const config = buildConfigPayload(data);

    const updatedAt =
      data?.updatedAt && typeof data.updatedAt.toDate === "function"
        ? data.updatedAt.toDate().toISOString()
        : null;

    return NextResponse.json({
      config,
      exists: snap.exists,
      updatedAt,
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_CONFIG_GET]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível carregar as configurações de sindicância.",
      },
      { status: 500 }
    );
  }
}

// PUT /api/inteligencia/sindicancia/configuracao -> Atualiza opções e/ou prazos por cliente
export async function PUT(request) {
  try {
    const auth = await authorize({ rota: getRoutePermission(), request });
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

    const hasExplicitConfig =
      body.config && typeof body.config === "object" && !Array.isArray(body.config);
    const hasLegacyConfig =
      !hasExplicitConfig && ARRAY_FIELDS.some((field) => field in body);
    const hasConfigPayload = hasExplicitConfig || hasLegacyConfig;

    const hasClientesPrazos =
      body.clientesPrazos !== undefined && body.clientesPrazos !== null;

    const hasAnalistasPayload =
      body.analistas !== undefined && body.analistas !== null;

    const hasUsuariosSci2Vinculos =
      body.usuariosSci2Vinculos !== undefined &&
      body.usuariosSci2Vinculos !== null;

    if (
      hasClientesPrazos &&
      (typeof body.clientesPrazos !== "object" ||
        Array.isArray(body.clientesPrazos))
    ) {
      return NextResponse.json(
        {
          code: "INVALID_BODY",
          error: "Formato inválido para prazos de clientes.",
        },
        { status: 400 }
      );
    }

    if (hasAnalistasPayload && !Array.isArray(body.analistas)) {
      return NextResponse.json(
        {
          code: "INVALID_BODY",
          error: "Formato inválido para lista de analistas.",
        },
        { status: 400 }
      );
    }

    if (
      hasUsuariosSci2Vinculos &&
      (typeof body.usuariosSci2Vinculos !== "object" ||
        Array.isArray(body.usuariosSci2Vinculos))
    ) {
      return NextResponse.json(
        {
          code: "INVALID_BODY",
          error: "Formato inválido para vínculos de analistas SCI2.",
        },
        { status: 400 }
      );
    }

    if (
      !hasConfigPayload &&
      !hasClientesPrazos &&
      !hasAnalistasPayload &&
      !hasUsuariosSci2Vinculos
    ) {
      return NextResponse.json(
        { code: "INVALID_BODY", error: "Nenhuma alteração enviada." },
        { status: 400 }
      );
    }

    const vinculosEntries = [];
    if (hasUsuariosSci2Vinculos) {
      for (const [rawUid, rawSci2Id] of Object.entries(
        body.usuariosSci2Vinculos
      )) {
        const uid = typeof rawUid === "string" ? rawUid.trim() : "";
        if (!uid) continue;

        if (rawSci2Id === null || rawSci2Id === "") {
          vinculosEntries.push({ uid, sindicanteIdSci2: null });
          continue;
        }

        const parsedId = toPositiveInt(rawSci2Id);
        if (parsedId === null) {
          return NextResponse.json(
            {
              code: "INVALID_SCI2_ID",
              error:
                "ID de analista SCI2 inválido informado para um dos usuários.",
            },
            { status: 400 }
          );
        }

        vinculosEntries.push({ uid, sindicanteIdSci2: parsedId });
      }
    }

    const prazosEntries = [];
    if (hasClientesPrazos) {
      for (const [rawId, rawPrazo] of Object.entries(body.clientesPrazos)) {
        const clienteId = typeof rawId === "string" ? rawId.trim() : "";
        if (!clienteId) continue;

        const parsed = parsePrazoInput(rawPrazo);
        if (!parsed.valid) {
          return NextResponse.json(
            {
              code: "INVALID_PRAZO",
              error: `Prazo inválido informado para o cliente. Utilize um número inteiro de 0 a ${MAX_PRAZO_DIAS} dias.`,
            },
            { status: 400 }
          );
        }

        prazosEntries.push({ clienteId, prazo: parsed.value });
      }
    }

    let savedConfig = null;
    let savedAnalistas = null;
    let updatedVinculos = null;

    if (hasAnalistasPayload || vinculosEntries.length > 0) {
      const configRef = adminDb.collection(COLLECTION_NAME).doc(DOC_ID);
      const currentConfigSnap = await configRef.get();
      const previousAnalistas = currentConfigSnap.exists
        ? sanitizeUidArray(currentConfigSnap.data()?.analistas)
        : [];

      const nextAnalistas = hasAnalistasPayload
        ? sanitizeUidArray(body.analistas)
        : null;

      const vinculoByUid = new Map(
        vinculosEntries.map((item) => [item.uid, item.sindicanteIdSci2])
      );

      const uidsToRead = new Set(vinculoByUid.keys());
      if (nextAnalistas) {
        for (const uid of nextAnalistas) uidsToRead.add(uid);
        for (const uid of previousAnalistas) uidsToRead.add(uid);
      }

      const uidList = Array.from(uidsToRead);
      const snapshots =
        uidList.length > 0
          ? await adminDb.getAll(
              ...uidList.map((uid) => adminDb.collection("usuarios").doc(uid))
            )
          : [];
      const userSnapMap = new Map(snapshots.map((snap) => [snap.id, snap]));

      const effectiveAnalistasSet = new Set(
        nextAnalistas !== null ? nextAnalistas : previousAnalistas
      );

      // Validação obrigatória: todo analista ativo precisa ter sindicanteIdSci2
      for (const uid of effectiveAnalistasSet) {
        const snap = userSnapMap.get(uid);
        if (!snap?.exists) {
          if (hasAnalistasPayload && nextAnalistas?.includes(uid)) {
            return NextResponse.json(
              {
                code: "INVALID_USER",
                error: "Um dos analistas selecionados não foi encontrado.",
              },
              { status: 400 }
            );
          }
          continue;
        }
        const data = snap.data() || {};
        if (data.clienteId || data.role === "cliente") {
          return NextResponse.json(
            {
              code: "INVALID_USER",
              error:
                "Usuários do tipo cliente não podem ser definidos como analistas.",
            },
            { status: 400 }
          );
        }

        const effectiveSci2Id = vinculoByUid.has(uid)
          ? vinculoByUid.get(uid)
          : toPositiveInt(data.sindicanteIdSci2);

        if (effectiveSci2Id === null) {
          const nomeUsuario =
            typeof data.nome === "string" && data.nome.trim()
              ? data.nome.trim()
              : uid;
          return NextResponse.json(
            {
              code: "MISSING_SCI2_LINK",
              error: `Vincule o usuário "${nomeUsuario}" a um analista do SCI2 antes de ativá-lo como sindicante.`,
            },
            { status: 400 }
          );
        }
      }

      const updates = [];
      if (vinculosEntries.length > 0) {
        updatedVinculos = {};
      }

      const previousAnalistasSet = new Set(previousAnalistas);

      for (const uid of uidList) {
        const snap = userSnapMap.get(uid);
        if (!snap?.exists) continue;
        const data = snap.data() || {};
        if (data.clienteId || data.role === "cliente") continue;

        const patch = {};

        if (vinculoByUid.has(uid)) {
          const sci2Id = vinculoByUid.get(uid);
          patch.sindicanteIdSci2 =
            sci2Id === null ? FieldValue.delete() : sci2Id;
          updatedVinculos[uid] = sci2Id;
        }

        if (nextAnalistas !== null) {
          const isNowAnalista = effectiveAnalistasSet.has(uid);
          const wasAnalista = previousAnalistasSet.has(uid);
          if (isNowAnalista) {
            patch.sindicante = true;
          } else if (wasAnalista || data.sindicante === true) {
            patch.sindicante = false;
          }
        }

        if (Object.keys(patch).length > 0) {
          patch.atualizadoEm = FieldValue.serverTimestamp();
          updates.push({ ref: snap.ref, patch });
        }
      }

      for (let i = 0; i < updates.length; i += 450) {
        const chunk = updates.slice(i, i + 450);
        const batch = adminDb.batch();
        for (const item of chunk) {
          batch.update(item.ref, item.patch);
        }
        await batch.commit();
      }

      if (hasAnalistasPayload) {
        savedAnalistas = nextAnalistas;
      }
    }

    if (hasConfigPayload || hasAnalistasPayload) {
      const updatePayload = {
        andamento: FieldValue.delete(),
        andamentoCampo: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedByUid: auth.access.uid,
      };

      if (hasConfigPayload) {
        const source = hasExplicitConfig ? body.config : body;
        savedConfig = buildConfigPayload(source, { uppercase: true });
        Object.assign(updatePayload, savedConfig);
      }

      if (savedAnalistas !== null) {
        updatePayload.analistas = savedAnalistas;
      }

      await adminDb
        .collection(COLLECTION_NAME)
        .doc(DOC_ID)
        .set(updatePayload, { merge: true });
    }

    let updatedPrazos = null;
    if (prazosEntries.length > 0) {
      const refs = prazosEntries.map((item) =>
        adminDb.collection("clientes").doc(item.clienteId)
      );
      const snapshots = await adminDb.getAll(...refs);
      const prazoById = new Map(
        prazosEntries.map((item) => [item.clienteId, item.prazo])
      );

      const updates = [];
      updatedPrazos = {};

      for (const snap of snapshots) {
        if (!snap.exists) continue;
        const data = snap.data() || {};
        if (data?.modulosContratados?.sindicancias?.ativo !== true) continue;

        const prazo = prazoById.get(snap.id);
        updates.push({ ref: snap.ref, prazo });
        updatedPrazos[snap.id] = prazo;
      }

      for (let i = 0; i < updates.length; i += 450) {
        const chunk = updates.slice(i, i + 450);
        const batch = adminDb.batch();
        for (const item of chunk) {
          batch.update(item.ref, {
            "modulosContratados.sindicancias.prazo":
              item.prazo === null ? FieldValue.delete() : item.prazo,
            atualizadoEm: FieldValue.serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    return NextResponse.json({
      ok: true,
      ...(savedConfig ? { config: savedConfig } : {}),
      ...(savedAnalistas !== null ? { updatedAnalistas: savedAnalistas } : {}),
      ...(updatedVinculos ? { updatedVinculos } : {}),
      ...(updatedPrazos ? { updatedPrazos } : {}),
    });
  } catch (error) {
    console.error(
      "[SINDICANCIA_CONFIG_PUT]",
      error?.code || error?.message
    );
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível salvar as configurações de sindicância.",
      },
      { status: 500 }
    );
  }
}
