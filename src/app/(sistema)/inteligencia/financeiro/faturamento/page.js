"use client";

import React from "react";
import { motion } from "framer-motion";
import { Receipt } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function InteligenciaFinanceiroFaturamentoPage() {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-5 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Financeiro — Faturamento
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Gestão e acompanhamento de faturamento financeiro.
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
      >
        <Card className="border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Receipt className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Módulo de Faturamento em construção
            </h2>
            <p className="mt-1 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
              Esta página foi estruturada e está pronta para receber as
              funcionalidades de faturamento.
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
