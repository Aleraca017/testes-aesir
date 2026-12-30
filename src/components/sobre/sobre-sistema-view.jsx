"use client";

import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const TIPO_ALTERACAO_LABEL = {
  add: {
    label: "Adição",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
  alt: {
    label: "Alteração",
    dotClass: "bg-sky-500",
    textClass: "text-sky-700 dark:text-sky-400",
  },
  cancel: {
    label: "Remoção",
    dotClass: "bg-red-500",
    textClass: "text-red-700 dark:text-red-400",
  },
};

function formatDateBr(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export function SobreSistemaView({ initialData }) {
  const versaoAtual = initialData?.versaoAtual || "1.0.0";
  const ultimaAtualizacao = formatDateBr(initialData?.ultimaAtualizacao);
  const changelogs = Array.isArray(initialData?.changelogs)
    ? initialData.changelogs
    : [];

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 lg:py-10 space-y-6">
      <motion.div
        data-tour="sobre-cabecalho"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-1"
      >
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Sobre o Sistema
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Versão atual e histórico de atualizações do AESIR.
        </p>
      </motion.div>

      {/* Versão do Sistema */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.04 }}
      >
        <Card
          data-tour="sobre-versao"
          className="border-zinc-200/80 dark:border-zinc-800/80"
        >
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Image
                src="/logos/AESIR_complete.png"
                alt="AESIR"
                width={140}
                height={34}
                priority
                className="h-7 w-auto object-contain invert dark:invert-0"
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Desenvolvido por Odeen company
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
                Versão atual
              </span>
              <span className="inline-block font-mono rounded-lg border border-zinc-200 bg-zinc-100 px-3 py-1 text-base font-bold text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
                v{versaoAtual}
              </span>
              {ultimaAtualizacao && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Atualizado em {ultimaAtualizacao}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Atualizações */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.08 }}
      >
        <Card
          data-tour="sobre-atualizacoes"
          className="border-zinc-200/80 dark:border-zinc-800/80"
        >
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Atualizações</CardTitle>
          </CardHeader>

          <CardContent>
            {changelogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Nenhuma atualização disponível para os seus grupos no momento.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                {changelogs.map((ch, idx) => {
                  const alteracoes = Array.isArray(ch.alteracoes)
                    ? ch.alteracoes
                    : [];
                  const dataFormatada = formatDateBr(ch.dataCriacao);

                  return (
                    <div
                      key={`${ch.versao}-${ch.dataCriacao || "sem-data"}-${idx}`}
                      className={cn(
                        "space-y-3 py-5 first:pt-0 last:pb-0"
                      )}
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                            v{ch.versao}
                          </span>
                          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                            {ch.titulo}
                          </h2>
                        </div>

                        {dataFormatada && (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {dataFormatada}
                          </span>
                        )}
                      </div>

                      {alteracoes.length > 0 && (
                        <ul className="space-y-2 pl-1">
                          {alteracoes.map((alt, altIdx) => {
                            const info =
                              TIPO_ALTERACAO_LABEL[alt.tipo] ||
                              TIPO_ALTERACAO_LABEL.alt;

                            return (
                              <li
                                key={`${ch.versao}-${idx}-alt-${altIdx}`}
                                className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300"
                              >
                                <span
                                  className={cn(
                                    "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                                    info.dotClass
                                  )}
                                />
                                <div className="space-y-0.5">
                                  <span
                                    className={cn(
                                      "font-medium mr-1.5",
                                      info.textClass
                                    )}
                                  >
                                    [{info.label}]
                                  </span>
                                  {alt.pagina && alt.pagina !== "Geral" && (
                                    <span className="font-medium text-zinc-900 dark:text-zinc-100 mr-1.5">
                                      {alt.pagina}:
                                    </span>
                                  )}
                                  <span>{alt.descricao}</span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
