"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Briefcase,
  Radio,
  Ticket,
  ArrowRight,
  Gauge,
  Newspaper,
  Settings2,
  FilePlus2,
  MessageSquare,
  Play,
  Sparkles,
  CheckCircle2,
  Compass,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useComercialDriverTour } from "@/components/comercial/comercial-tour-bar";

export function ComercialHubView() {
  const tourSteps = useMemo(
    () => [
      {
        id: "hub-header",
        element: '[data-tour="hub-header"]',
        title: "Sua Central AESIR",
        description:
          "Acesse seus módulos de monitoramento e atendimento em um só lugar, com um tour rápido em cada tela.",
        instruction: "Clique em Próximo para ver os dois módulos.",
        side: "bottom",
        align: "start",
      },
      {
        id: "hub-webmon",
        element: '[data-tour="hub-card-webmon"]',
        title: "1. Webmonitoramento",
        description:
          "Acompanhe indicadores de Sentimento, Cargas, Redes Sociais e Marketplaces, receba alertas no Feed ao vivo e ajuste cidades, palavras-chave e queries (E / OU).",
        instruction:
          "Entre para filtrar gráficos, ler matérias e personalizar suas regras.",
        side: "right",
        align: "start",
      },
      {
        id: "hub-tickets",
        element: '[data-tour="hub-card-tickets"]',
        title: "2. Tickets",
        description:
          "Abra solicitações com formulário dinâmico, acompanhe o andamento em tempo real em Meus Tickets e converse direto pelo chat com a equipe.",
        instruction:
          "Ao abrir um chamado em Nova Solicitação, ele aparece na hora em Meus Tickets.",
        side: "left",
        align: "start",
      },
      {
        id: "hub-playbook",
        element: '[data-tour="hub-playbook"]',
        title: "Guia sempre disponível",
        description:
          "No topo de cada módulo você encontra o botão Iniciar Tour e atalhos para ir direto a qualquer etapa da tela.",
        side: "top",
        align: "center",
      },
    ],
    []
  );

  const { startTour } = useComercialDriverTour({ steps: tourSteps });

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 lg:py-10 space-y-8">
      {/* Cabeçalho */}
      <motion.div
        data-tour="hub-header"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-100/10">
            <Briefcase className="h-6 w-6 text-zinc-800 dark:text-zinc-200" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                Plataforma AESIR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Operação &amp; Autoatendimento
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Central de Módulos
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
              Escolha um módulo abaixo para acompanhar indicadores, operar seus fluxos e explorar cada recurso na prática.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            onClick={() => startTour(0)}
            className="bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-emerald-500 dark:hover:bg-emerald-400 dark:text-zinc-950 font-semibold"
          >
            <Play className="h-4 w-4 mr-1.5 fill-current" />
            Tour Rápido
          </Button>
        </div>
      </motion.div>

      {/* Cards dos Módulos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Webmonitoramento */}
        <motion.div
          data-tour="hub-card-webmon"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
        >
          <Card className="h-full flex flex-col justify-between border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 hover:border-blue-500/50 transition-all shadow-xs">
            <CardHeader className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-500/25 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Radio className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  3 Abas • 4 Motores
                </span>
              </div>

              <div className="space-y-1.5">
                <CardTitle className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Webmonitoramento
                </CardTitle>
                <CardDescription className="text-sm text-zinc-600 dark:text-zinc-400">
                  Monitore imprensa, rodovias, redes sociais e marketplaces para a{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    TransVanguard Logística
                  </strong>
                  , com dashboards clicáveis e alertas ao vivo.
                </CardDescription>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Gauge className="h-3.5 w-3.5 text-blue-500" />
                    Dashboards
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    KPIs, polaridade, fontes, radar e detalhamento.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Newspaper className="h-3.5 w-3.5 text-emerald-500" />
                    Feed Ao Vivo
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Alertas em tempo real, leitura e ajuste de sentimento.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <Settings2 className="h-3.5 w-3.5 text-amber-500" />
                    Configurar
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Cidades, keywords, queries E/OU e marketplaces.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="px-6 pb-6 pt-0 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <Compass className="h-4 w-4 text-emerald-500" />
                <span>Guia passo a passo na tela</span>
              </div>

              <Link href="/comercial/webmonitoramento">
                <Button className="bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 font-semibold">
                  Acessar Webmonitoramento
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </motion.div>

        {/* Card 2: Tickets */}
        <motion.div
          data-tour="hub-card-tickets"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
        >
          <Card className="h-full flex flex-col justify-between border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80 hover:border-emerald-500/50 transition-all shadow-xs">
            <CardHeader className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Ticket className="h-6 w-6" />
                </div>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Portal do Cliente
                </span>
              </div>

              <div className="space-y-1.5">
                <CardTitle className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
                  Tickets e Atendimento
                </CardTitle>
                <CardDescription className="text-sm text-zinc-600 dark:text-zinc-400">
                  Abra solicitações em{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    Nova Solicitação
                  </strong>{" "}
                  e acompanhe status, marcos e chat em tempo real por{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    Meus Tickets
                  </strong>
                  .
                </CardDescription>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <FilePlus2 className="h-3.5 w-3.5 text-emerald-500" />
                    Nova Solicitação
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Time, tipo com SLA, perguntas dinâmicas e anexos.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    <MessageSquare className="h-3.5 w-3.5 text-sky-500" />
                    Meus Tickets
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Etapas em tempo real, marcos, chat e cancelamento.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="px-6 pb-6 pt-0 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <Compass className="h-4 w-4 text-emerald-500" />
                <span>Atualização em tempo real no Portal do Cliente</span>
              </div>

              <Link href="/comercial/tickets">
                <Button className="bg-zinc-900 hover:bg-zinc-800 text-zinc-50 dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-950 font-semibold">
                  Acessar Tickets
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Como usar os recursos da tela */}
      <motion.div
        data-tour="hub-playbook"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
      >
        <Card className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/80">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-base font-bold text-zinc-950 dark:text-zinc-50">
              Como navegar pelos módulos
            </CardTitle>
            <CardDescription className="text-xs">
              Recursos disponíveis em todas as telas para você explorar no seu ritmo.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-2 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                1. Tour guiado por etapa
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Clique em <strong>Iniciar Tour</strong> para destacar cada área da tela com explicações diretas sobre o que ela faz.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-sky-500 shrink-0" />
                2. Interação em tempo real
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Clique nos gráficos para detalhar ocorrências, gere novos alertas no Feed ou acompanhe um Ticket do início ao fim.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                <CheckCircle2 className="h-4 w-4 text-amber-500 shrink-0" />
                3. Restaure quando quiser
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Use o botão <strong>Reiniciar</strong> no topo da tela sempre que quiser voltar os dados ao estado original.
              </p>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
