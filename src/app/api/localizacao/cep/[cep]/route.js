import { handleCepLookup } from "@/lib/cep";

// GET /api/localizacao/cep/[cep] -> Consulta endereço, coordenadas e IBGE via BrasilAPI v2
export async function GET(request, context) {
  const params = await context.params;
  return handleCepLookup(request, params?.cep || "");
}
