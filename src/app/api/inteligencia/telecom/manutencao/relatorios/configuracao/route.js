import { NextResponse } from "next/server";
import { centraisDb, Timestamp } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getSession } from "@/lib/session";
import { auditLog, getClientIp, isSameOrigin } from "@/lib/security";
import { DEFAULT_RELATORIO_CAMPO_SCHEMA } from "@/constants/relatorio-campo-schema";
import {
  CONFIG_COLLECTION,
  CONFIG_DOC_ID,
  loadActiveRelatorioSchema,
  sanitizeRelatorioSchema,
} from "@/lib/relatorio-campo-config";

// Alterar/restaurar a configuração exige a permissão da tela de configurações (admin inclusive via canAccessRoute)
const ROTA_CONFIGURACAO = "inteligencia-telecom-manutencao-configuracoes";

// GET /api/inteligencia/telecom/manutencao/relatorios/configuracao
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const config = await loadActiveRelatorioSchema();
    return NextResponse.json(config);
  } catch (error) {
    console.error("[RELATORIO_CONFIG_GET]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao carregar configuração." },
      { status: 500 }
    );
  }
}

// PUT /api/inteligencia/telecom/manutencao/relatorios/configuracao
export async function PUT(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: ROTA_CONFIGURACAO, request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const valid = sanitizeRelatorioSchema(body?.fases);
    if (!valid.ok) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: valid.error },
        { status: 400 }
      );
    }

    const session = await getSession().catch(() => null);
    const atualizadoPor =
      session?.email || session?.uid || auth.access?.uid || "sistema";
    const agora = Timestamp.now();

    await centraisDb
      .collection(CONFIG_COLLECTION)
      .doc(CONFIG_DOC_ID)
      .set({
        fases: valid.fases,
        atualizadoEm: agora,
        atualizadoPor,
      });

    await auditLog("relatorio_campo_schema_atualizado", {
      ip,
      uid: auth.access?.uid || null,
      totalFases: valid.fases.length,
    });

    return NextResponse.json({
      success: true,
      fases: valid.fases,
      isDefault: false,
      atualizadoEm: agora.toDate().toISOString(),
      atualizadoPor,
    });
  } catch (error) {
    console.error("[RELATORIO_CONFIG_PUT]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao salvar configuração." },
      { status: 500 }
    );
  }
}

// DELETE /api/inteligencia/telecom/manutencao/relatorios/configuracao
// Restaura o schema padrão removendo a customização salva
export async function DELETE(request) {
  const ip = getClientIp(request);

  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    const auth = await authorize({ rota: ROTA_CONFIGURACAO, request });
    if (!auth.ok) return auth.response;

    if (!centraisDb) {
      return NextResponse.json(
        { code: "SERVER_ERROR", error: "Banco 'centrais' indisponível." },
        { status: 503 }
      );
    }

    await centraisDb
      .collection(CONFIG_COLLECTION)
      .doc(CONFIG_DOC_ID)
      .delete();

    await auditLog("relatorio_campo_schema_restaurado", {
      ip,
      uid: auth.access?.uid || null,
    });

    return NextResponse.json({
      success: true,
      fases: DEFAULT_RELATORIO_CAMPO_SCHEMA,
      isDefault: true,
      atualizadoEm: null,
      atualizadoPor: null,
    });
  } catch (error) {
    console.error("[RELATORIO_CONFIG_DELETE]", error?.code || error?.message);
    return NextResponse.json(
      { code: "SERVER_ERROR", error: "Erro ao restaurar configuração padrão." },
      { status: 500 }
    );
  }
}
