import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getAuthenticatedAccountSummary } from "@/lib/conta-server";
import { MinhaContaView } from "@/components/conta/minha-conta-view";

export const metadata = {
  title: "Minha Conta | AESIR",
  description:
    "Gerencie a foto do seu avatar, visualize os dados da conta e altere sua senha no AESIR.",
};

async function ContaServerLoader() {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const account = await getAuthenticatedAccountSummary(session);
  if (!account) {
    redirect("/");
  }

  return <MinhaContaView initialAccount={account} />;
}

function ContaLoadingFallback() {
  return (
    <div className="mx-auto max-w-5xl px-6 py-8 lg:py-10 space-y-8 animate-pulse">
      <div className="h-16 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="h-52 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
          <div className="h-64 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
        </div>
        <div className="lg:col-span-5">
          <div className="h-[440px] rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
        </div>
      </div>
    </div>
  );
}

export default function ContaPage() {
  return (
    <Suspense fallback={<ContaLoadingFallback />}>
      <ContaServerLoader />
    </Suspense>
  );
}
