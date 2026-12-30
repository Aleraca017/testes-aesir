import { handlePermissoesUsuarioPatch } from "@/lib/grupos-acesso-server";

// PATCH /api/gerencia/portal-do-cliente/grupos-acesso/permissoes-usuario
export async function PATCH(request) {
  return handlePermissoesUsuarioPatch(request, {
    scope: "cliente",
    rota: "gerencia-clientes-grupos-acesso",
  });
}
