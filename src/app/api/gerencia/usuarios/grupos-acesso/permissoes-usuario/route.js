import { handlePermissoesUsuarioPatch } from "@/lib/grupos-acesso-server";

// PATCH /api/gerencia/usuarios/grupos-acesso/permissoes-usuario
export async function PATCH(request) {
  return handlePermissoesUsuarioPatch(request, {
    scope: "interno",
    rota: "gerencia-usuarios-grupos-acesso",
  });
}
