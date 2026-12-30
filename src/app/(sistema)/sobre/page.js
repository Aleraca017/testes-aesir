import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getSobreSistemaData } from "@/lib/sobre-server";
import { SobreSistemaView } from "@/components/sobre/sobre-sistema-view";

export const metadata = {
  title: "Sobre o Sistema | AESIR",
  description:
    "Versão atual e histórico de atualizações do sistema AESIR.",
};

async function SobreServerLoader() {
  const session = await getSession();
  if (!session) {
    redirect("/");
  }

  const sobreData = await getSobreSistemaData(session);
  if (!sobreData) {
    redirect("/home");
  }

  return <SobreSistemaView initialData={sobreData} />;
}

function SobreLoadingFallback() {
  return (
    <div className="mx-auto max-w-4xl px-6 py-8 lg:py-10 space-y-6 animate-pulse">
      <div className="h-14 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
      <div className="h-28 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
      <div className="h-64 rounded-xl bg-zinc-200/70 dark:bg-zinc-900/60" />
    </div>
  );
}

export default function SobrePage() {
  return (
    <Suspense fallback={<SobreLoadingFallback />}>
      <SobreServerLoader />
    </Suspense>
  );
}
