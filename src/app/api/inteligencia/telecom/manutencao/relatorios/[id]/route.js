import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { loadActiveRelatorioSchema } from "@/lib/relatorio-campo-config";
import { formatRelatorioSummary } from "../route";

const COLLECTION_NAME = "relatorios_manutencao";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function formatFullRelatorio(id, data = {}, activeSchema = []) {
  const base = formatRelatorioSummary(id, data);
  const campo =
    data.preenchimentoCampo && typeof data.preenchimentoCampo === "object"
      ? {
          ...data.preenchimentoCampo,
          preenchidoEm: serializeTimestamp(data.preenchimentoCampo.preenchidoEm),
        }
      : null;

  const fin =
    data.finalizacaoInterna && typeof data.finalizacaoInterna === "object"
      ? {
          origem: data.finalizacaoInterna.origem || "",
          duplaValidacao: Array.isArray(data.finalizacaoInterna.duplaValidacao)
            ? data.finalizacaoInterna.duplaValidacao
            : [],
          houveAlteracoes: Boolean(data.finalizacaoInterna.houveAlteracoes),
          "alterações":
            data.finalizacaoInterna["alterações"] ||
            data.finalizacaoInterna.alteracoes ||
            "",
          nota: Number.isFinite(Number(data.finalizacaoInterna.nota))
            ? Number(data.finalizacaoInterna.nota)
            : 5,
          observacoes: data.finalizacaoInterna.observacoes || "",
          melhorias: data.finalizacaoInterna.melhorias || "",
          finalizadoEm: serializeTimestamp(data.finalizacaoInterna.finalizadoEm),
          finalizadoPor: data.finalizacaoInterna.finalizadoPor || "",
        }
      : null;

  const schema =
    Array.isArray(campo?.schemaSnapshot) && campo.schemaSnapshot.length > 0
      ? campo.schemaSnapshot
      : activeSchema;

  return {
    ...base,
    preenchimentoCampo: campo,
    finalizacaoInterna: fin,
    schema,
  };
}

// GET /api/inteligencia/telecom/manutencao/relatorios/[id]
export async function GET(request, context) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const params = await context.params;
    const id = String(params?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do relatório é obrigatório." },
        { status: 400 }
      );
    }

    const [docSnap, activeSchemaCfg] = await Promise.all([
      centraisDb.collection(COLLECTION_NAME).doc(id).get(),
      loadActiveRelatorioSchema(),
    ]);
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Relatório não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      relatorio: formatFullRelatorio(
        docSnap.id,
        docSnap.data(),
        activeSchemaCfg.fases
      ),
    });
  } catch (error) {
    console.error("[RELATORIO_MANUTENCAO_ID_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao carregar relatório." },
      { status: 500 }
    );
  }
}

// PATCH /api/inteligencia/telecom/manutencao/relatorios/[id]
// - action === "renovar_token": gera novo token criptografado enquanto status === 'Pendente'
// - action === "finalizar_internamente": salva finalizacaoInterna e muda status para 'Concluido'
export async function PATCH(request, context) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const params = await context.params;
    const id = String(params?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "ID do relatório é obrigatório." },
        { status: 400 }
      );
    }

    const docRef = centraisDb.collection(COLLECTION_NAME).doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Relatório não encontrado." },
        { status: 404 }
      );
    }

    const existing = docSnap.data() || {};
    const body = await request.json().catch(() => ({}));

    if (body?.action === "renovar_token") {
      if (existing.status !== "Pendente") {
        return NextResponse.json(
          {
            code: "INVALID_STATE",
            error: "Só é possível gerar link enquanto o relatório está Pendente.",
          },
          { status: 400 }
        );
      }

      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");

      await docRef.update({
        token: tokenHash,
        tokenValido: true,
        atualizadoEm: Timestamp.now(),
      });

      await auditLog("relatorio_manutencao_token_renovado", {
        ip,
        uid: auth.access.uid,
        relatorioId: id,
      });

      return NextResponse.json({
        success: true,
        rawToken,
      });
    }

    if (body?.action === "finalizar_internamente") {
      if (existing.status !== "campoPreenchido") {
        return NextResponse.json(
          {
            code: "INVALID_STATE",
            error:
              "O relatório só pode ser finalizado internamente após o preenchimento em campo.",
          },
          { status: 400 }
        );
      }

      const fin =
        body?.finalizacaoInterna && typeof body.finalizacaoInterna === "object"
          ? body.finalizacaoInterna
          : body;

      const origem = typeof fin?.origem === "string" ? fin.origem.trim() : "";
      if (!ORIGEM_FINALIZACAO_OPCOES.includes(origem)) {
        return NextResponse.json(
          { code: "INVALID_INPUT", error: "Selecione uma origem válida." },
          { status: 400 }
        );
      }

      const duplaValidacaoRaw = Array.isArray(fin?.duplaValidacao)
        ? fin.duplaValidacao
        : [];
      const duplaValidacao = Array.from(
        new Set(
          duplaValidacaoRaw
            .map((v) => (typeof v === "string" ? v.trim() : ""))
            .filter((v) => DUPLA_VALIDACAO_OPCOES.includes(v))
        )
      );

      const houveAlteracoes = Boolean(fin?.houveAlteracoes);
      const alteracoesTexto = houveAlteracoes
        ? String(fin?.["alterações"] ?? fin?.alteracoes ?? "").trim()
        : "";

      if (houveAlteracoes && !alteracoesTexto) {
        return NextResponse.json(
          {
            code: "INVALID_INPUT",
            error: "Descreva quais alterações ocorreram.",
          },
          { status: 400 }
        );
      }

      const notaParsed = Number.parseInt(String(fin?.nota ?? "5"), 10);
      const nota = Number.isFinite(notaParsed)
        ? Math.max(0, Math.min(10, notaParsed))
        : 5;

      const observacoes =
        typeof fin?.observacoes === "string" ? fin.observacoes.trim() : "";
      const melhorias =
        typeof fin?.melhorias === "string" ? fin.melhorias.trim() : "";

      const session = await getSession();
      const finalizadoPor =
        session?.name || session?.email || auth.access?.uid || "Usuário";
      const agora = Timestamp.now();

      const finalizacaoInterna = {
        origem,
        duplaValidacao,
        houveAlteracoes,
        "alterações": alteracoesTexto,
        nota,
        observacoes,
        melhorias,
        finalizadoEm: agora,
        finalizadoPor,
        finalizadoPorUid: auth.access.uid,
      };

      const updateData = {
        finalizacaoInterna,
        status: "Concluido",
        tokenValido: false,
        atualizadoEm: agora,
      };

      await docRef.update(updateData);

      await auditLog("relatorio_manutencao_concluido", {
        ip,
        uid: auth.access.uid,
        relatorioId: id,
        origem,
        nota,
      });

      return NextResponse.json({
        success: true,
        relatorio: formatFullRelatorio(id, { ...existing, ...updateData }),
      });
    }

    return NextResponse.json(
      { code: "INVALID_INPUT", error: "Ação inválida." },
      { status: 400 }
    );
  } catch (error) {
    console.error("[RELATORIO_MANUTENCAO_ID_PATCH]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Não foi possível atualizar o relatório." },
      { status: 500 }
    );
  }
}
