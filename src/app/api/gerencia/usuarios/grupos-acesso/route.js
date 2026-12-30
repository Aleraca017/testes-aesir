import {
  handleGruposAcessoGet,
  handleGruposAcessoPost,
  handleGruposAcessoPatch,
  handleGruposAcessoDelete,
} from "@/lib/grupos-acesso-server";

const SCOPE_CONFIG = {
  scope: "interno",
  rota: "gerencia-usuarios-grupos-acesso",
};

// GET /api/gerencia/usuarios/grupos-acesso
export async function GET(request) {
  return handleGruposAcessoGet(request, SCOPE_CONFIG);
}

// POST /api/gerencia/usuarios/grupos-acesso
export async function POST(request) {
  return handleGruposAcessoPost(request, SCOPE_CONFIG);
}

// PATCH /api/gerencia/usuarios/grupos-acesso
export async function PATCH(request) {
  return handleGruposAcessoPatch(request, SCOPE_CONFIG);
}

// DELETE /api/gerencia/usuarios/grupos-acesso
export async function DELETE(request) {
  return handleGruposAcessoDelete(request, SCOPE_CONFIG);
}
