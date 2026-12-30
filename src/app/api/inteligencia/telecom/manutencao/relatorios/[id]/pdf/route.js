import { NextResponse } from "next/server";
import { centraisDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { auditLog, getClientIp } from "@/lib/security";
import { loadActiveRelatorioSchema } from "@/lib/relatorio-campo-config";
import {
  buildRelatorioManutencaoPdfBuffer,
  buildRelatorioPdfFilename,
} from "@/lib/relatorio-manutencao-pdf";

const COLLECTION_NAME = "relatorios_manutencao";

function serializeTimestamp(ts) {
  if (!ts) return null;
  if (typeof ts?.toDate === "function") return ts.toDate().toISOString();
  if (typeof ts === "string") return ts;
  return null;
}

function normalizeRelatorioForPdf(id, data = {}, fallbackSchema = []) {
  const db =
    data.dadosBasicos && typeof data.dadosBasicos === "object"
      ? data.dadosBasicos
      : {};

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
      : fallbackSchema;

  return {
    id,
    status: typeof data.status === "string" ? data.status : "Pendente",
    criadoEm: serializeTimestamp(data.criadoEm),
    criadoPorNome: typeof data.criadoPorNome === "string" ? data.criadoPorNome : "",
    clienteNome: typeof data.clienteNome === "string" ? data.clienteNome : "",
    dadosBasicos: {
      siteId: db.siteId || "",
      siteNome: db.siteNome || "",
      codigoMsan: db.codigoMsan || "",
      caUtilizado: db.caUtilizado || "",
      contemGradil: Boolean(db.contemGradil),
      dataInicio: serializeTimestamp(db.dataInicio),
      dataFotos: serializeTimestamp(db.dataFotos),
      dataFim: serializeTimestamp(db.dataFim),
      detentoraSite: db.detentoraSite || "",
      enderecoSite: db.enderecoSite || "",
      gradeGpon: Boolean(db.gradeGpon),
      "houveAlterações": db["houveAlterações"] || db.houveAlteracoes || "",
      linkMaps: db.linkMaps || "",
      qtdMsan: Number.isFinite(Number(db.qtdMsan)) ? Math.trunc(Number(db.qtdMsan)) : 0,
      tipoGabinete: db.tipoGabinete || "",
      tipoRede: db.tipoRede || "",
      tipoServico: db.tipoServico || "",
      subStatus: db.subStatus || "",
      prestadorId: db.prestadorId || "",
      prestadorNome: db.prestadorNome || "",
    },
    preenchimentoCampo: campo,
    finalizacaoInterna: fin,
    schema,
  };
}

// GET /api/inteligencia/telecom/manutencao/relatorios/[id]/pdf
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

    const docSnap = await centraisDb.collection(COLLECTION_NAME).doc(id).get();
    if (!docSnap.exists) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Relatório não encontrado." },
        { status: 404 }
      );
    }

    const data = docSnap.data() || {};
    if (data.status !== "Concluido") {
      return NextResponse.json(
        {
          code: "INVALID_STATE",
          error: "O PDF só pode ser gerado quando o relatório estiver concluído.",
        },
        { status: 400 }
      );
    }

    const hasSchemaSnapshot =
      Array.isArray(data.preenchimentoCampo?.schemaSnapshot) &&
      data.preenchimentoCampo.schemaSnapshot.length > 0;
    const fallbackSchema = hasSchemaSnapshot
      ? []
      : (await loadActiveRelatorioSchema()).fases;

    const relatorio = normalizeRelatorioForPdf(docSnap.id, data, fallbackSchema);
    const pdfBuffer = await buildRelatorioManutencaoPdfBuffer(relatorio);
    const filename = buildRelatorioPdfFilename(relatorio);

    await auditLog("relatorio_manutencao_pdf_gerado", {
      ip: getClientIp(request),
      uid: auth.access.uid,
      relatorioId: id,
    });

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[RELATORIO_MANUTENCAO_PDF_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro interno ao gerar PDF do relatório." },
      { status: 500 }
    );
  }
}
