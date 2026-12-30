"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  AlertTriangle,
  Wrench,
  Check,
  X,
  Layers,
  Calendar,
  User,
  PlusCircle,
  FileEdit,
  Ban,
  ArrowRight,
  ScrollText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { cn } from "@/lib/utils";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const TIPOS_CHANGELOG = {
  base: {
    label: "Alteração Base",
    icone: Sparkles,
    badgeClass:
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400",
  },
  migracao: {
    label: "Migração do Sistema",
    icone: AlertTriangle,
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
  },
  reset_config: {
    label: "Reset de Configurações",
    icone: Wrench,
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:border-purple-500/30 dark:bg-purple-500/15 dark:text-purple-400",
  },
};

const TIPOS_ALTERACAO = {
  add: {
    label: "Adição",
    icone: PlusCircle,
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  alt: {
    label: "Alteração",
    icone: FileEdit,
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
  },
  cancel: {
    label: "Cancelamento",
    icone: Ban,
    badgeClass:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400",
  },
};

function normalizarTexto(texto) {
  if (!texto || typeof texto !== "string") return "";
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function matchPagina(itemPagina, currentPathname) {
  if (!itemPagina || !currentPathname) return false;
  const pNorm = normalizarTexto(itemPagina);
  const pathNorm = normalizarTexto(currentPathname);

  if (pNorm.includes(pathNorm) || pathNorm.includes(pNorm)) return true;

  if (pathNorm.includes("usuarios") && pNorm.includes("usuario")) return true;
  if (pathNorm.includes("equipes") && pNorm.includes("equipe")) return true;
  if (
    pathNorm.includes("solicitacoes") &&
    (pNorm.includes("solicitac") || pNorm.includes("solicitacoes"))
  )
    return true;
  if (pathNorm.includes("clientes") && pNorm.includes("cliente")) return true;
  if (pathNorm.includes("changelogs") && pNorm.includes("changelog")) return true;

  return false;
}

function formatarData(dataIso) {
  if (!dataIso) return "";
  try {
    const data = new Date(dataIso);
    return data.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dataIso;
  }
}

export function ChangelogListener({ userUid = "global" }) {
  const { apiFetch } = useApiAuth();
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);

  const [changelogs, setChangelogs] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [activeChangelog, setActiveChangelog] = useState(null);
  const [floatingPill, setFloatingPill] = useState(null);

  const storageKey = `aesir_changelogs_vistos_${userUid}`;

  const obterVistos = useCallback(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }, [storageKey]);

  const salvarVisto = useCallback(
    (changelogId) => {
      if (typeof window === "undefined" || !changelogId) return;
      try {
        const vistos = obterVistos();
        vistos.add(changelogId);
        localStorage.setItem(storageKey, JSON.stringify(Array.from(vistos)));
      } catch (err) {
        console.error("[CHANGELOG_STORAGE]", err);
      }
    },
    [storageKey, obterVistos]
  );

  // Registra no próprio documento do changelog no Firestore: vistoPor: [{ uid, nome, data }]
  const registrarVisualizacaoNoServidor = useCallback(async (changelogId) => {
    if (!changelogId) return;
    try {
      await apiFetch("/api/changelogs/visto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ changelogId }),
      });
    } catch (err) {
      console.error("[CHANGELOG_VISTO_SYNC]", err);
    }
  }, [apiFetch]);

  // Busca changelogs ativos da API
  const buscarChangelogs = useCallback(async () => {
    try {
      const response = await apiFetch("/api/changelogs/ativos", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data.changelogs) ? data.changelogs : [];
    } catch {
      return [];
    }
  }, [apiFetch]);

  // Avalia se há changelog a ser exibido para a rota atual
  const avaliarExibicao = useCallback(
    (listaChangelogs, rotaAtual) => {
      if (!Array.isArray(listaChangelogs) || listaChangelogs.length === 0) return;

      const vistos = obterVistos();

      // Procura primeiro se há algum changelog ainda NÃO visto pelo usuário (no storage local ou no documento do banco)
      const naoVisto = listaChangelogs.find(
        (ch) => !vistos.has(ch.id) && !ch.jaVisto
      );

      if (naoVisto) {
        setActiveChangelog(naoVisto);
        setModalOpen(true);
        setFloatingPill(null);
        registrarVisualizacaoNoServidor(naoVisto.id);
        salvarVisto(naoVisto.id);
        return;
      }

      // Se todos já foram vistos no modal principal, verifica se a página recém-acessada
      // possui alterações registradas no changelog mais recente para exibir uma pílula flutuante informativa
      const ultimoChangelog = listaChangelogs[0];
      if (ultimoChangelog && Array.isArray(ultimoChangelog.alteracoes)) {
        const alteracoesDestaPagina = ultimoChangelog.alteracoes.filter((alt) =>
          matchPagina(alt.pagina, rotaAtual)
        );

        if (alteracoesDestaPagina.length > 0) {
          setFloatingPill({
            changelog: ultimoChangelog,
            alteracoes: alteracoesDestaPagina,
          });
          return;
        }
      }

      setFloatingPill(null);
    },
    [obterVistos, registrarVisualizacaoNoServidor, salvarVisto]
  );

  // Carrega changelogs e avalia exibição na montagem e em cada alteração de rota
  useEffect(() => {
    let isMounted = true;

    async function processarNavegacao() {
      await Promise.resolve();
      if (!isMounted) return;

      let lista = changelogs;
      if (!Array.isArray(lista) || lista.length === 0) {
        lista = await buscarChangelogs();
        if (!isMounted) return;
        setChangelogs(lista);
      }

      avaliarExibicao(lista, pathname);
    }

    processarNavegacao();

    return () => {
      isMounted = false;
    };
  }, [pathname, changelogs, buscarChangelogs, avaliarExibicao]);

  const handleFecharModal = () => {
    if (activeChangelog?.id) {
      salvarVisto(activeChangelog.id);
      registrarVisualizacaoNoServidor(activeChangelog.id);
    }
    setModalOpen(false);
  };

  useEscapeToClose(Boolean(modalOpen && activeChangelog), handleFecharModal);

  const handleEntendi = () => {
    if (activeChangelog?.id) {
      salvarVisto(activeChangelog.id);
      registrarVisualizacaoNoServidor(activeChangelog.id);
    }
    setModalOpen(false);
  };

  const handleAbrirDoPill = () => {
    if (floatingPill?.changelog) {
      setActiveChangelog(floatingPill.changelog);
      setModalOpen(true);
      setFloatingPill(null);
      salvarVisto(floatingPill.changelog.id);
      registrarVisualizacaoNoServidor(floatingPill.changelog.id);
    }
  };

  // Separa as alterações da página atual das demais alterações
  const { alteracoesDestaPagina, outrasAlteracoes } = React.useMemo(() => {
    if (!activeChangelog?.alteracoes) {
      return { alteracoesDestaPagina: [], outrasAlteracoes: [] };
    }

    const desta = [];
    const outras = [];

    activeChangelog.alteracoes.forEach((alt) => {
      if (matchPagina(alt.pagina, pathname)) {
        desta.push(alt);
      } else {
        outras.push(alt);
      }
    });

    return { alteracoesDestaPagina: desta, outrasAlteracoes: outras };
  }, [activeChangelog, pathname]);

  const infoTipo =
    TIPOS_CHANGELOG[activeChangelog?.tipo] || TIPOS_CHANGELOG.base;
  const IconeTipo = infoTipo.icone;

  return (
    <>
      {/* Pílula Flutuante Discreta no Canto Inferior Direito quando há novidades específicas na página */}
      <AnimatePresence>
        {!modalOpen && floatingPill && (
          <motion.aside
            key="changelog-floating-pill"
            aria-label="Novidades da versão"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed bottom-5 right-5 z-40 max-w-sm rounded-2xl border border-zinc-200/90 bg-white/95 p-3.5 shadow-xl backdrop-blur-md dark:border-zinc-800/90 dark:bg-zinc-950/95"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-zinc-900 dark:text-zinc-100">
                    v{floatingPill.changelog.versao}
                  </span>
                  <span className="text-[11px] text-zinc-400">&bull;</span>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Novidades nesta página
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-1 mt-0.5">
                  {floatingPill.changelog.titulo}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAbrirDoPill}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 underline underline-offset-4 hover:text-zinc-600 dark:text-zinc-100 dark:hover:text-zinc-300 cursor-pointer"
                  >
                    <span>Ver alterações</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFloatingPill(null)}
                    className="text-[11px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 ml-auto cursor-pointer"
                  >
                    Dispensar
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFloatingPill(null)}
                aria-label="Fechar notificação"
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Modal / Dialog Principal de Exibição do Changelog ao Mudar de Página */}
      <AnimatePresence>
        {modalOpen && activeChangelog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={handleFecharModal}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Card do Modal */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 14 }}
              transition={{ type: "spring", damping: 26, stiffness: 280 }}
              role="dialog"
              aria-modal="true"
              className="relative z-50 w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 max-h-[90vh] flex flex-col justify-between overflow-hidden"
            >
              {/* Botão Fechar X */}
              <button
                type="button"
                onClick={handleFecharModal}
                aria-label="Fechar modal de changelog"
                className="absolute top-5 right-5 flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="overflow-y-auto pr-1 space-y-5">
                {/* Cabeçalho */}
                <div className="space-y-2 pr-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono rounded-md border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-xs font-bold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                      v{activeChangelog.versao}
                    </span>

                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                        infoTipo.badgeClass
                      )}
                    >
                      <IconeTipo className="h-3 w-3" />
                      {infoTipo.label}
                    </span>
                  </div>

                  <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug">
                    {activeChangelog.titulo}
                  </h2>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5" />
                      {activeChangelog.autorNome}
                    </span>
                    {activeChangelog.dataCriacao && (
                      <>
                        <span>&bull;</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatarData(activeChangelog.dataCriacao)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Banner de Alerta se for Migração */}
                {activeChangelog.tipo === "migracao" && (
                  <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <strong className="font-semibold block">
                        Aviso de Migração de Infraestrutura
                      </strong>
                      <p className="opacity-90 leading-relaxed">
                        Esta versão contempla uma migração estrutural do sistema. Durante este período, algumas funcionalidades poderão apresentar oscilações ou indisponibilidade pontual.
                      </p>
                    </div>
                  </div>
                )}

                {/* Banner de Alerta se for Reset de Configurações */}
                {activeChangelog.tipo === "reset_config" && (
                  <div className="flex items-start gap-3 rounded-xl border border-purple-500/30 bg-purple-500/10 p-4 text-purple-900 dark:text-purple-200">
                    <Wrench className="h-5 w-5 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
                    <div className="text-xs space-y-1">
                      <strong className="font-semibold block">
                        Ação Necessária: Redefinição de Parâmetros
                      </strong>
                      <p className="opacity-90 leading-relaxed">
                        Esta versão requer que parâmetros específicos ou preferências da sua conta sejam revalidados ou redefinidos para que você continue usufruindo dos recursos com precisão.
                      </p>
                    </div>
                  </div>
                )}

                {/* Seção 1: Alterações especificamente da página atual */}
                {alteracoesDestaPagina.length > 0 && (
                  <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Novidades específicas desta página
                      </span>
                    </div>

                    <div className="space-y-2 pt-1">
                      {alteracoesDestaPagina.map((alt, idx) => {
                        const tipoAlt =
                          TIPOS_ALTERACAO[alt.tipo] || TIPOS_ALTERACAO.alt;
                        const IconeAlt = tipoAlt.icone;

                        return (
                          <div
                            key={idx}
                            className="rounded-lg border border-emerald-500/20 bg-white p-3 dark:border-emerald-500/20 dark:bg-zinc-900 text-xs space-y-1"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                  tipoAlt.badgeClass
                                )}
                              >
                                <IconeAlt className="h-3 w-3" />
                                {tipoAlt.label}
                              </span>
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                {alt.pagina || "Geral"}
                              </span>
                            </div>
                            <p className="text-zinc-700 dark:text-zinc-300 text-[11px] leading-relaxed">
                              {alt.descricao}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Seção 2: Todas as alterações desta versão */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between border-b border-zinc-200 pb-2 dark:border-zinc-800">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <Layers className="h-4 w-4 text-zinc-500" />
                      <span>
                        {alteracoesDestaPagina.length > 0
                          ? "Outras alterações da versão"
                          : "Todas as alterações desta versão"}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400 font-mono">
                      {activeChangelog.alteracoes?.length || 0} registro(s)
                    </span>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {(alteracoesDestaPagina.length > 0
                      ? outrasAlteracoes
                      : activeChangelog.alteracoes
                    )?.map((alt, idx) => {
                      const tipoAlt =
                        TIPOS_ALTERACAO[alt.tipo] || TIPOS_ALTERACAO.alt;
                      const IconeAlt = tipoAlt.icone;

                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/40 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                tipoAlt.badgeClass
                              )}
                            >
                              <IconeAlt className="h-3 w-3" />
                              {tipoAlt.label}
                            </span>
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                              {alt.pagina || "Geral"}
                            </span>
                          </div>
                          <p className="text-zinc-700 dark:text-zinc-300 text-[11px] leading-relaxed">
                            {alt.descricao}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Rodapé com botões de ação */}
              <div className="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleFecharModal}
                  className="w-full sm:w-auto"
                >
                  Fechar
                </Button>
                <Button
                  type="button"
                  onClick={handleEntendi}
                  className="w-full sm:w-auto"
                >
                  <Check className="h-4 w-4 mr-1.5" />
                  Entendi as Atualizações
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
