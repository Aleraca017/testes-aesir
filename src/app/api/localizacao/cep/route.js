import { handleCepLookup } from "@/lib/cep";

// GET /api/localizacao/cep?cep=89010025 -> Consulta endereço, coordenadas e IBGE via BrasilAPI v2
export async function GET(request) {
  const cep = request.nextUrl.searchParams.get("cep") || "";
  return handleCepLookup(request, cep);
}
