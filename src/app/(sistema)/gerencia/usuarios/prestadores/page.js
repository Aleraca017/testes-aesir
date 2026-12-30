"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Briefcase,
  Clock,
  Users,
  Building,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function GerenciaUsuariosPrestadoresPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="prestadores-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Usuários</span>
            <span>&bull;</span>
            <span>Prestadores</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
              <Briefcase className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
              Usuários Prestadores
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              Em breve
            </span>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Gestão de acessos e contas dedicadas a prestadores de serviço externos.
          </p>
        </div>

        <div data-tour="prestadores-atalhos" className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" asChild>
            <Link href="/gerencia/usuarios/internos">
              <Users className="h-4 w-4" />
              Usuários Internos
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/gerencia/portal-do-cliente/usuarios">
              <Building className="h-4 w-4" />
              Usuários Clientes
            </Link>
          </Button>
        </div>
      </motion.div>

      {/* Card de Módulo em Desenvolvimento */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card data-tour="prestadores-aviso" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300 mb-3">
              <Sparkles className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">
              Módulo de Prestadores disponível em breve
            </CardTitle>
            <CardDescription className="max-w-2xl text-sm">
              Esta rota está reservada para a configuração e controle de acesso de
              prestadores de serviço. Assim que os parâmetros e regras desse perfil
              forem definidos, o cadastro e a gestão estarão disponíveis aqui.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-col gap-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/70 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900/40">
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  Enquanto isso, utilize os módulos ativos de usuários
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Você já pode gerenciar colaboradores internos, contas de clientes e
                  grupos de acesso normalmente.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" asChild>
                  <Link href="/gerencia/usuarios/grupos-acesso">
                    <ShieldCheck className="h-4 w-4" />
                    Grupos de Acesso
                  </Link>
                </Button>
                <Button size="sm" asChild>
                  <Link href="/gerencia/usuarios/internos">
                    <Users className="h-4 w-4" />
                    Ir para Usuários
                  </Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
