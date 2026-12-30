import { NextResponse } from "next/server";
import { authorize } from "@/lib/authorize";
import { loadSgrSiteSource, SGR_SITE_FONTES } from "@/lib/sgr-sites";

// GET /api/ferramentas/sgr/sites?fonte=isystems|ihs|sba&uf=...&tipo=...&detentora=...&ancora=...&status=...&regiao=...&q=...
export async function GET(request) {
  try {
    const auth = await authorize({ rota: "ferramentas-sgr", request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const fonteParam = (searchParams.get("fonte") || "").toLowerCase();

    if (!SGR_SITE_FONTES[fonteParam]) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Fonte de torres inválida. Utilize isystems, ihs ou sba.",
        },
        { status: 400 }
      );
    }

    const data = loadSgrSiteSource(fonteParam);
    if (!data) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Fonte de torres não encontrada." },
        { status: 404 }
      );
    }

    const uf = (searchParams.get("uf") || "").trim().toUpperCase();
    const tipo = (searchParams.get("tipo") || "").trim();
    const detentora = (searchParams.get("detentora") || "").trim();
    const ancora = (searchParams.get("ancora") || "").trim();
    const status = (searchParams.get("status") || "").trim();
    const regiao = (searchParams.get("regiao") || "").trim();
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const hasServerFilter = Boolean(
      uf || tipo || detentora || ancora || status || regiao || q
    );

    const sites = hasServerFilter
      ? data.items.filter((item) => {
          if (uf && item.uf !== uf) return false;
          if (tipo && item.tipo !== tipo) return false;
          if (detentora && item.detentora !== detentora) return false;
          if (ancora && item.ancora !== ancora) return false;
          if (status && item.status !== status) return false;
          if (regiao && item.regiao !== regiao) return false;
          if (!q) return true;
          return (
            item.codigo.toLowerCase().includes(q) ||
            item.nome.toLowerCase().includes(q) ||
            item.armario.toLowerCase().includes(q) ||
            item.msan.toLowerCase().includes(q) ||
            item.endereco.toLowerCase().includes(q) ||
            item.cidade.toLowerCase().includes(q) ||
            item.uf.toLowerCase().includes(q) ||
            item.detentora.toLowerCase().includes(q) ||
            item.ancora.toLowerCase().includes(q)
          );
        })
      : data.items;

    return NextResponse.json({
      fonte: data.fonte,
      fonteLabel: data.fonteLabel,
      totalBase: data.totalBase,
      totalComCoordenadas: data.totalComCoordenadas,
      totalSemCoordenadas: data.totalSemCoordenadas,
      totalFiltrado: sites.length,
      filtrosDisponiveis: data.filtrosDisponiveis,
      sites,
    });
  } catch (error) {
    console.error("[SGR_SITES_GET]", error?.message || error);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar torres de telecom para o mapa SGR.",
      },
      { status: 500 }
    );
  }
}
