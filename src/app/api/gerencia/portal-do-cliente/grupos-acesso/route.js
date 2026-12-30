import {
  handleGruposAcessoGet,
  handleGruposAcessoPost,
  handleGruposAcessoPatch,
  handleGruposAcessoDelete,
} from "@/lib/grupos-acesso-server";

const SCOPE_CONFIG = {
  scope: "cliente",
  rota: "gerencia-clientes-grupos-acesso",
};

// GET /api/gerencia/portal-do-cliente/grupos-acesso
export async function GET(request) {
  return handleGruposAcessoGet(request, SCOPE_CONFIG);
}

// POST /api/gerencia/portal-do-cliente/grupos-acesso
export async function POST(request) {
  return handleGruposAcessoPost(request, SCOPE_CONFIG);
}

// PATCH /api/gerencia/portal-do-cliente/grupos-acesso
export async function PATCH(request) {
  return handleGruposAcessoPatch(request, SCOPE_CONFIG);
}

// DELETE /api/gerencia/portal-do-cliente/grupos-acesso
export async function DELETE(request) {
  return handleGruposAcessoDelete(request, SCOPE_CONFIG);
}
