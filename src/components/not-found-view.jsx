"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";

export function NotFoundView({ variant = "standalone" }) {
  const router = useRouter();
  const isStandalone = variant === "standalone";

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/home");
  };

  const card = (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="w-full max-w-md"
    >
      <Card className="border-zinc-200/80 bg-zinc-50/50 shadow-lg backdrop-blur-xs dark:border-zinc-800/80 dark:bg-zinc-900/40">
        <CardContent className="flex flex-col items-center space-y-5 p-8 text-center">
          <div className="space-y-2">
            <p
              aria-hidden="true"
              className="font-mono text-6xl font-black tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              404
            </p>
            <div className="mx-auto h-1 w-12 rounded-full bg-zinc-900 dark:bg-zinc-200" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Página não encontrada
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Esta página não existe ou não está mais disponível.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 pt-1 sm:flex-row">
            <Link
              href="/home"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-zinc-900 px-4 text-sm font-semibold text-zinc-50 shadow-sm transition-colors hover:bg-zinc-900/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-50/90 dark:focus-visible:ring-zinc-300"
            >
              <Home className="h-4 w-4" />
              Ir para o início
            </Link>

            <Button
              type="button"
              variant="outline"
              onClick={handleGoBack}
              className="h-10 flex-1"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Button>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );

  if (!isStandalone) {
    return (
      <div className="flex min-h-full w-full items-center justify-center px-4 py-12">
        {card}
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 w-full flex-col items-center justify-center overflow-hidden bg-zinc-50 px-6 py-12 text-zinc-900 transition-colors duration-200 dark:bg-black dark:text-zinc-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(161,161,170,0.14),transparent_55%)] dark:bg-[radial-gradient(circle_at_50%_30%,rgba(63,63,70,0.22),transparent_60%)]"
      />

      <div className="absolute top-5 right-5 sm:top-6 sm:right-6 z-20">
        <ThemeToggle />
      </div>

      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-6">
        <Link href="/home" aria-label="AESIR">
          <Image
            src="/logos/AESIR_complete.png"
            alt="AESIR"
            width={140}
            height={34}
            priority
            className="h-7 w-auto object-contain invert dark:invert-0"
          />
        </Link>

        {card}

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Odeen company
        </p>
      </div>
    </div>
  );
}
