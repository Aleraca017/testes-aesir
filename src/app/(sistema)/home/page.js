"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Newspaper,
  Radio,
  Search,
  SquareKanban,
  Ticket,
  UserSearch,
  Wallet,
  Wrench,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Lousa } from "@/components/home/lousa";

const modulos = [
  {
    titulo: "Telecomunicações",
    descricao: "Cuida dos sites monitorados e da rotina das equipes de campo.",
    itens: [
      "Sites monitorados, checklists e furtos",
      "Controle de acesso dos técnicos",
      "Relatórios de manutenção com fotos",
      "Plantão e atendimento pelo Octadesk",
    ],
    icone: Radio,
    corBorda: "border-blue-500/30 hover:border-blue-500/60",
    corFundoIcone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    corBadge: "bg-blue-500",
  },
  {
    titulo: "Sindicâncias",
    descricao: "Conduz cada caso da abertura até o encerramento.",
    itens: [
      "Abertura e tratativa dos casos",
      "Acompanhamento por status e prazo",
      "Metas mensais da equipe",
      "Integração com o SCi2",
    ],
    icone: AlertTriangle,
    corBorda: "border-red-500/30 hover:border-red-500/60",
    corFundoIcone: "bg-red-500/10 text-red-600 dark:text-red-400",
    corBadge: "bg-red-500",
  },
  {
    titulo: "Investigações",
    descricao: "Apoia a análise de inteligência, as diligências e os relatórios técnicos.",
    itens: [
      "Cadastro e avaliação de agentes de campo",
      "Mapa operacional com agentes e torres",
      "Rotas e mapas para planejar diligências",
    ],
    icone: Search,
    corBorda: "border-emerald-500/30 hover:border-emerald-500/60",
    corFundoIcone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    corBadge: "bg-emerald-500",
  },
  {
    titulo: "Operação",
    descricao: "Organiza quem está de serviço e como acionar a resposta.",
    itens: [
      "Escalas e trocas de folga",
      "Postos e plantão da equipe",
      "Padrões de arquivamento",
      "Cálculo de pronta resposta",
    ],
    icone: Activity,
    corBorda: "border-amber-500/30 hover:border-amber-500/60",
    corFundoIcone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    corBadge: "bg-amber-500",
  },
];

const recursos = [
  {
    titulo: "Atendimento ao cliente",
    descricao: "Solicitações dos clientes acompanhadas etapa por etapa.",
    icone: Ticket,
  },
  {
    titulo: "Webmonitoramento",
    descricao: "Publicações em tempo real e análise de sentimento.",
    icone: Newspaper,
  },
  {
    titulo: "Financeiro",
    descricao: "Lançamentos de pagamento e faturamento dos serviços.",
    icone: Wallet,
  },
  {
    titulo: "Recrutamento",
    descricao: "Seleção de agentes e rating de desempenho.",
    icone: UserSearch,
  },
  {
    titulo: "Ferramentas",
    descricao: "SGR, Monta Mapas e calculadora de pronta resposta.",
    icone: Wrench,
  },
  {
    titulo: "Gestão e Planner",
    descricao: "Usuários, permissões, clientes, equipes e pedidos de melhoria.",
    icone: SquareKanban,
  },
];

export default function SistemaHomePage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <motion.header
        data-tour="home-cabecalho"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mb-8 max-w-3xl space-y-3"
      >
        <h1 className="text-3xl font-bold tracking-tight">AESIR</h1>
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Advanced Evaluation System Intelligence Response
        </p>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          É o sistema da Odeen que reúne inteligência e operação no mesmo lugar: recebe as
          solicitações dos clientes, organiza o trabalho de cada equipe, registra o que
          acontece em campo e leva essas informações até o financeiro. O menu lateral
          mostra as telas liberadas para o seu perfil.
        </p>
      </motion.header>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <Lousa />
      </motion.div>

      <h2 className="mt-12 mb-4 text-xl font-semibold tracking-tight">O que o AESIR faz</h2>
      <div
        data-tour="home-modulos"
        className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4"
      >
        {modulos.map((mod, index) => {
          const Icon = mod.icone;
          return (
            <motion.div
              key={mod.titulo}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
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
                    <span className={`h-2.5 w-2.5 rounded-full ${mod.corBadge}`} />
                  </div>
                  <CardTitle className="text-lg">{mod.titulo}</CardTitle>
                  <CardDescription>{mod.descricao}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                    {mod.itens.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span
                          className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${mod.corBadge}`}
                        />
                        {item}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <ul
        data-tour="home-recursos"
        className="mt-8 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3"
      >
        {recursos.map(({ titulo, descricao, icone: Icon }) => (
          <li
            key={titulo}
            className="flex gap-3 border-t border-zinc-200 py-4 dark:border-zinc-800"
          >
            <Icon
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
            />
            <div>
              <h3 className="text-sm font-semibold">{titulo}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {descricao}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
