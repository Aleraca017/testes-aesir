"use client";

import React, { useMemo } from "react";
import {
  ArrowUpRight,
  Building2,
  GitBranch,
  Layers,
  Link2,
  Mail,
  User,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { getUserInitials } from "@/lib/meu-time";
import { TimeMemberTcgCard } from "@/components/time/tcg-card";

export function MembroDetalhesSheet({
  open,
  onOpenChange,
  membro,
  organograma,
  isShowTime = false,
  onFocusMembro,
}) {
  const { nivelNome, nivelCurto, nivelRank, superior, subordinadosDiretos } =
    useMemo(() => {
      if (!membro || !organograma) {
        return {
          nivelNome: null,
          nivelCurto: null,
          nivelRank: null,
          superior: null,
          subordinadosDiretos: [],
        };
      }
      const niveis = Array.isArray(organograma.niveis)
        ? organograma.niveis
        : [];
      const membros = Array.isArray(organograma.membros)
        ? organograma.membros
        : [];

      const nivelIdx = niveis.findIndex((n) => n.id === membro.nivelId);
      const nivelObj = nivelIdx >= 0 ? niveis[nivelIdx] : null;
      const nivelLabel = nivelObj
        ? `${nivelIdx + 1}º • ${nivelObj.nome}`
        : "Sem nível definido";

      const sup = membro.superiorUid
        ? membros.find((m) => m.uid === membro.superiorUid) || null
        : null;

      const subs = membros
        .filter((m) => m.superiorUid === membro.uid)
        .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));

      return {
        nivelNome: nivelLabel,
        nivelCurto: nivelObj?.nome || null,
        nivelRank: nivelIdx >= 0 ? nivelIdx + 1 : null,
        superior: sup,
        subordinadosDiretos: subs,
      };
    }, [membro, organograma]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onClose={() => onOpenChange?.(false)}>
        {membro && (
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <User className="h-3.5 w-3.5" />
                Detalhes do Colaborador
              </div>
              <SheetTitle>{membro.nome}</SheetTitle>
              <SheetDescription>
                {membro.cargo || "Cargo não informado"}
              </SheetDescription>
            </SheetHeader>

            {/* Card Alter Ego TCG (quando configurado) */}
            {membro.alterEgo?.ativo && (
              <div className="flex flex-col items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-950 p-4 dark:border-zinc-800">
                <TimeMemberTcgCard
                  isShowTime
                  compact
                  member={{
                    ...membro,
                    nivelNome: nivelCurto,
                    nivelRank,
                  }}
                />
                {!isShowTime && (
                  <p className="text-center text-[11px] text-zinc-400">
                    Ative o botão ShowTime no topo da página para destacar os cards TCG no fluxograma.
                  </p>
                )}
              </div>
            )}

            {/* Card de Perfil */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-4">
              <div className="flex items-center gap-3.5">
                {membro.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={membro.avatarUrl}
                    alt={membro.nome}
                    className="h-14 w-14 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-base font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {getUserInitials(membro.nome)}
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                    {membro.nome}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 truncate">
                    {membro.cargo || "Cargo não informado"}
                  </p>
                  {membro.email && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{membro.email}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800/80">
                <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Layers className="h-3 w-3" />
                    Nível
                  </span>
                  <p className="mt-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {nivelNome}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Building2 className="h-3 w-3" />
                      Diretorias no Time
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(() => {
                        const dirs = Array.isArray(membro.diretorias)
                          ? membro.diretorias
                          : [];
                        if (dirs.length === 0) {
                          return (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              Não informada
                            </span>
                          );
                        }
                        return dirs.map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[11px] font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                          >
                            {d}
                          </span>
                        ));
                      })()}
                    </div>
                  </div>

                  <div className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      <GitBranch className="h-3 w-3" />
                      UENs no Time
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {(() => {
                        const uens = Array.isArray(membro.uens)
                          ? membro.uens
                          : [];
                        if (uens.length === 0) {
                          return (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              Não informada
                            </span>
                          );
                        }
                        return uens.map((u) => (
                          <span
                            key={u}
                            className="inline-flex items-center rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                          >
                            {u}
                          </span>
                        ));
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Superior Direto */}
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Link2 className="h-3.5 w-3.5" />
                Reporta diretamente a
              </h3>
              {superior ? (
                <button
                  type="button"
                  onClick={() => {
                    onFocusMembro?.(superior.uid);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {superior.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={superior.avatarUrl}
                        alt={superior.nome}
                        className="h-8 w-8 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                      />
                    ) : (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-[11px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {getUserInitials(superior.nome)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {superior.nome}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {superior.cargo || "Cargo não informado"}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400" />
                </button>
              ) : (
                <div className="rounded-xl border border-dashed border-zinc-200 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  Topo da cadeia ou sem superior direto vinculado.
                </div>
              )}
            </div>

            {/* Subordinados Diretos */}
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <Users className="h-3.5 w-3.5" />
                Subordinados diretos ({subordinadosDiretos.length})
              </h3>
              {subordinadosDiretos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  Nenhum colaborador reporta diretamente a este perfil.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {subordinadosDiretos.map((sub) => (
                    <button
                      key={sub.uid}
                      type="button"
                      onClick={() => onFocusMembro?.(sub.uid)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {sub.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sub.avatarUrl}
                            alt={sub.nome}
                            className="h-7 w-7 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                          />
                        ) : (
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-[10px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                            {getUserInitials(sub.nome)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {sub.nome}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {sub.cargo || "Cargo não informado"}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <SheetFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange?.(false)}
          >
            Fechar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
