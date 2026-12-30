"use client";

import React from "react";
import { motion } from "framer-motion";
import { Radio, AlertTriangle, Search, Activity } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const modulos = [
  {
    titulo: "Telecomunicações",
    descricao: "Gestão de canais, redes e comunicações operacionais.",
    icone: Radio,
    corBorda: "border-blue-500/30 hover:border-blue-500/60",
    corFundoIcone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    corBadge: "bg-blue-500",
  },
  {
    titulo: "Sindicâncias",
    descricao: "Acompanhamento de processos administrativos e apurações.",
    icone: AlertTriangle,
    corBorda: "border-red-500/30 hover:border-red-500/60",
    corFundoIcone: "bg-red-500/10 text-red-600 dark:text-red-400",
    corBadge: "bg-red-500",
  },
  {
    titulo: "Investigações",
    descricao: "Análise de inteligência, diligências e relatórios técnicos.",
    icone: Search,
    corBorda: "border-emerald-500/30 hover:border-emerald-500/60",
    corFundoIcone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    corBadge: "bg-emerald-500",
  },
  {
    titulo: "Operação",
    descricao: "Monitoramento em tempo real e coordenação tática.",
    icone: Activity,
    corBorda: "border-amber-500/30 hover:border-amber-500/60",
    corFundoIcone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    corBadge: "bg-amber-500",
  },
];

export default function SistemaHomePage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <motion.div
        data-tour="home-cabecalho"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="space-y-2 mb-10"
      >
        <h1 className="text-3xl font-bold tracking-tight">Painel Principal</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Selecione um dos módulos operacionais do sistema AESIR.
        </p>
      </motion.div>

      <div
        data-tour="home-modulos"
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4"
      >
        {modulos.map((mod, index) => {
          const Icon = mod.icone;
          return (
            <motion.div
              key={mod.titulo}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: index * 0.08 }}
            >
              <Card
                data-tour={index === 0 ? "home-modulo-card" : undefined}
                className={`h-full transition-all duration-200 ${mod.corBorda}`}
              >
                <CardHeader className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${mod.corFundoIcone}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${mod.corBadge}`}
                    />
                  </div>
                  <CardTitle className="text-lg">{mod.titulo}</CardTitle>
                  <CardDescription>{mod.descricao}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Módulo pronto para integração
                  </span>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
