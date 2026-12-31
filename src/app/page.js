import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/session";
import { createFormToken } from "@/lib/api-token";
import { LoginForm } from "@/components/auth/login-form";

// Quem já tem sessão válida é enviado direto para o sistema
async function LoginGate() {
  const session = await getSession();
  if (session) redirect("/home");
  // Token de curta duração exigido pelas rotas de API usadas antes do login.
  // Depende da hora atual, então só pode ser gerado no momento do pedido.
  await connection();
  return <LoginForm formToken={createFormToken("recuperar-senha")} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginGate />
    </Suspense>
  );
}
