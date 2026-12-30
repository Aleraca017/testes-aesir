"use client";

import React from "react";
import {
  Building2,
  GitBranch,
  Hexagon,
  Link2,
  Sparkles,
  Star,
  Users,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getUserInitials } from "@/lib/meu-time";

function resolveShowTimeProfile(member, isShowTime) {
  const ae = member?.alterEgo;
  const activeAlterEgo = Boolean(isShowTime && ae?.ativo);
  const nome =
    (activeAlterEgo && ae?.nome) || member?.nome || "Colaborador";
  const cargo =
    (activeAlterEgo && ae?.cargo) ||
    member?.cargo ||
    (activeAlterEgo ? "ShowTime Player" : "Cargo não informado");
  const fotoUrl =
    (activeAlterEgo && ae?.fotoUrl) || member?.avatarUrl || "";
  const overall =
    activeAlterEgo && typeof ae?.overall === "number" ? ae.overall : null;
  const habilidade = (activeAlterEgo && ae?.habilidade) || "";

  return {
    activeAlterEgo,
    nome,
    cargo,
    fotoUrl,
    overall,
    habilidade,
  };
}

function getShortPositionLabel(cargo, nivelNome) {
  const source = (cargo || nivelNome || "TIME").trim();
  if (!source) return "TIME";
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 1 && words[0].length <= 6) {
    return words[0].toUpperCase();
  }
  const first = words[0].toUpperCase();
  if (first.length <= 5) return first;
  return first.slice(0, 3);
}

/**
 * Card vertical estilo TCG (232x334 padrão ou 212x304 compacto), com:
 * - Modo corporativo vertical limpo (frente)
 * - Modo ShowTime inspirado nas cartas eFootball (moldura dourada/prismática,
 *   retrato full-bleed, OVR + posição no topo esquerdo, nome sobre degradê e pedestal com estrelas)
 */
export function TimeMemberTcgCard({
  member,
  isShowTime = false,
  compact = false,
  className,
}) {
  const profile = resolveShowTimeProfile(member, isShowTime);
  const dirs = Array.isArray(member?.diretorias) ? member.diretorias : [];
  const uens = Array.isArray(member?.uens) ? member.uens : [];

  const sizeClass = compact ? "h-[304px] w-[212px]" : "h-[334px] w-[232px]";

  if (isShowTime) {
    const hasAlterEgo = profile.activeAlterEgo;
    const ovrDisplay =
      profile.overall !== null
        ? profile.overall
        : member?.nivelRank
        ? Math.max(80, 100 - member.nivelRank * 2)
        : 90;
    const posSigla = getShortPositionLabel(profile.cargo, member?.nivelNome);

    return (
      <div
        className={cn(
          "relative overflow-hidden rounded-[16px] p-[3px] transition-all duration-300 select-none",
          sizeClass,
          member?.isDimmed
            ? "bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-900"
            : hasAlterEgo
            ? "showtime-card-shell bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700"
            : "bg-gradient-to-b from-zinc-500 via-zinc-700 to-zinc-900",
          member?.isSelected &&
            "ring-2 ring-amber-300 ring-offset-2 ring-offset-zinc-950 scale-[1.02]",
          className
        )}
      >
        {/* Brilho giratório na borda estilo ShowTime */}
        {!member?.isDimmed && (
          <div
            className={cn(
              "showtime-conic-ring pointer-events-none",
              !hasAlterEgo && "opacity-30"
            )}
          />
        )}

        {/* Interior da Carta TCG Vertical */}
        <div
          className={cn(
            "relative z-10 flex h-full w-full flex-col justify-between overflow-hidden rounded-[13px] border text-white",
            hasAlterEgo
              ? "border-amber-300/70 bg-[#070a14]"
              : "border-zinc-600/60 bg-zinc-950"
          )}
        >
          {/* Fundo prismático com raios estilo eFootball ShowTime */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: hasAlterEgo
                ? "radial-gradient(circle at 65% 28%, rgba(34,211,238,0.34), transparent 52%), radial-gradient(circle at 30% 65%, rgba(217,70,239,0.28), transparent 55%), linear-gradient(135deg, #06131c 0%, #091c22 35%, #170a28 75%, #05070e 100%)"
                : "radial-gradient(circle at 65% 25%, rgba(161,161,170,0.2), transparent 55%), linear-gradient(160deg, #18181b 0%, #09090b 100%)",
            }}
          />

          {/* Feixes geométricos no fundo */}
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                "repeating-linear-gradient(125deg, transparent, transparent 18px, rgba(251,191,36,0.22) 18px, rgba(251,191,36,0.22) 20px)",
            }}
          />

          {/* Foto full-bleed ocupando a carta */}
          {profile.fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.fotoUrl}
              alt={profile.nome}
              draggable={false}
              className="pointer-events-none absolute inset-0 h-[84%] w-full object-cover object-top select-none"
            />
          ) : (
            <div className="pointer-events-none absolute inset-x-0 top-8 flex h-[56%] items-center justify-center">
              <div
                className={cn(
                  "flex h-28 w-28 items-center justify-center rounded-full border-2 text-3xl font-black tracking-wider shadow-2xl",
                  hasAlterEgo
                    ? "border-amber-400/60 bg-black/50 text-amber-300"
                    : "border-zinc-700 bg-zinc-900/80 text-zinc-300"
                )}
              >
                {getUserInitials(profile.nome)}
              </div>
            </div>
          )}

          {/* Degradê inferior para leitura perfeita do nome e pedestal */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/25" />

          {/* Brilho holográfico deslizante */}
          {!member?.isDimmed && (
            <div
              className={cn(
                "showtime-foil-glare pointer-events-none z-20",
                !hasAlterEgo && "opacity-35"
              )}
            />
          )}

          {/* Cantoneiras metálicas douradas */}
          <div className="pointer-events-none absolute top-1 left-1 z-20 h-3 w-3 border-t-2 border-l-2 border-amber-300/80" />
          <div className="pointer-events-none absolute top-1 right-1 z-20 h-3 w-3 border-t-2 border-r-2 border-amber-300/80" />

          {/* TOPO: OVR + Posição + Brasão à esquerda | Badges à direita */}
          <div className="relative z-20 flex items-start justify-between p-3">
            <div className="flex flex-col items-center leading-none">
              <span
                className={cn(
                  "font-black tracking-tighter drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]",
                  compact ? "text-3xl" : "text-[34px]",
                  hasAlterEgo ? "text-yellow-300" : "text-zinc-100"
                )}
              >
                {ovrDisplay}
              </span>
              <span className="mt-0.5 text-xs font-black uppercase tracking-wider text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                {posSigla}
              </span>

              {/* Emblema / Diretoria abaixo da sigla (como a bandeira no eFootball) */}
              <div className="mt-1.5 flex items-center justify-center rounded border border-amber-300/50 bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-xs shadow">
                {dirs[0] || member?.nivelNome || "AESIR"}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1">
              {hasAlterEgo && (
                <span className="inline-flex items-center gap-1 rounded bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-zinc-950 shadow">
                  <Sparkles className="h-2.5 w-2.5" />
                  ShowTime
                </span>
              )}
              {member?.isCurrentUser && (
                <span className="rounded-full border border-emerald-400/50 bg-emerald-500/25 px-1.5 py-0.5 text-[8px] font-bold uppercase text-emerald-200 backdrop-blur-xs">
                  Você
                </span>
              )}
            </div>
          </div>

          {/* BASE: Nome grande em destaque + Cargo/Classe + Pedestal eFootball */}
          <div className="relative z-20 flex flex-col items-center">
            <div className="w-full px-3 pb-2 text-center">
              <p
                className={cn(
                  "truncate font-black tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,1)]",
                  compact ? "text-base" : "text-lg"
                )}
              >
                {profile.nome}
              </p>
              <p
                className={cn(
                  "truncate text-[11px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,1)]",
                  hasAlterEgo ? "text-cyan-300" : "text-zinc-300"
                )}
              >
                {profile.cargo}
              </p>
            </div>

            {/* Pedestal estilo eFootball com hexágono de habilidade + 5 estrelas */}
            <div className="w-full border-t border-amber-400/60 bg-gradient-to-b from-zinc-900/95 to-black px-3 py-2 flex flex-col items-center gap-1.5">
              <div className="flex items-center justify-center gap-1.5 max-w-full">
                <div
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                    hasAlterEgo
                      ? "border-cyan-400/70 bg-cyan-500/15 text-cyan-300"
                      : "border-zinc-700 bg-zinc-800 text-zinc-300"
                  )}
                >
                  {hasAlterEgo ? (
                    <Zap className="h-3 w-3" />
                  ) : (
                    <Hexagon className="h-3 w-3" />
                  )}
                </div>
                <span
                  className={cn(
                    "truncate text-[10px] font-semibold",
                    hasAlterEgo ? "text-amber-200" : "text-zinc-300"
                  )}
                >
                  {profile.habilidade ||
                    (uens.length > 0
                      ? uens.join(" • ")
                      : member?.nivelNome || "Time Interno")}
                </span>
              </div>

              <div className="flex items-center justify-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={cn(
                      "h-3 w-3",
                      hasAlterEgo
                        ? "fill-yellow-400 text-yellow-500 drop-shadow-[0_0_4px_rgba(250,204,21,0.85)]"
                        : "fill-zinc-400 text-zinc-500"
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          {member?.isDimmed && (
            <div className="pointer-events-none absolute inset-0 z-30 rounded-[13px] bg-zinc-950/70" />
          )}
        </div>
      </div>
    );
  }

  // MODO CORPORATIVO VERTICAL (padrão TCG/Crachá vertical)
  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white text-zinc-950 transition-all duration-150 select-none dark:bg-zinc-950 dark:text-zinc-50",
        sizeClass,
        member?.isSelected
          ? "border-zinc-950 shadow-lg ring-2 ring-zinc-950/20 dark:border-zinc-100 dark:ring-zinc-100/20"
          : member?.isAncestor || member?.isDescendant
          ? "border-emerald-500/80 shadow-md ring-1 ring-emerald-500/25 dark:border-emerald-400/80"
          : member?.isCurrentUser
          ? "border-zinc-400 shadow-sm ring-1 ring-emerald-500/35 dark:border-zinc-600"
          : "border-zinc-200/90 shadow-xs hover:border-zinc-400 hover:shadow-md dark:border-zinc-800 dark:hover:border-zinc-600",
        className
      )}
    >
      {/* Topo do Crachá Vertical */}
      <div className="flex items-center justify-between gap-1.5 border-b border-zinc-100 bg-zinc-50/80 px-3 py-2 dark:border-zinc-900 dark:bg-zinc-900/50">
        <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 truncate max-w-[140px]">
          {member?.nivelRank ? `${member.nivelRank}º • ` : ""}
          {member?.nivelNome || "Time"}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {member?.isCurrentUser && (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Você
            </span>
          )}
          {!member?.isCurrentUser && member?.isAncestor && (
            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-blue-700 dark:text-blue-300">
              Liderança
            </span>
          )}
          {!member?.isCurrentUser && member?.isDescendant && (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Equipe
            </span>
          )}
        </div>
      </div>

      {/* Retrato Central Vertical */}
      <div className="flex flex-1 flex-col items-center justify-center px-3 pt-2.5 pb-2 text-center">
        <div
          className={cn(
            "relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 shadow-xs dark:border-zinc-800 dark:bg-zinc-900",
            compact ? "h-24 w-24" : "h-28 w-28"
          )}
        >
          {member?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={member.avatarUrl}
              alt={member.nome}
              draggable={false}
              className="h-full w-full object-cover object-top select-none"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xl font-bold text-zinc-600 dark:text-zinc-300">
              {getUserInitials(member?.nome)}
            </div>
          )}
        </div>

        <div className="mt-2.5 w-full space-y-0.5">
          <p
            className={cn(
              "truncate font-bold text-zinc-950 dark:text-zinc-50",
              compact ? "text-xs" : "text-sm"
            )}
          >
            {member?.nome || "Colaborador"}
          </p>
          <p className="truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            {member?.cargo || "Cargo não informado"}
          </p>
        </div>

        {/* Tags de Diretorias e UENs */}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1 max-w-full">
          {dirs.slice(0, 2).map((d) => (
            <span
              key={`d-${d}`}
              className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300 max-w-[92px] truncate"
            >
              <Building2 className="h-2.5 w-2.5 shrink-0 opacity-70" />
              <span className="truncate">{d}</span>
            </span>
          ))}
          {uens.slice(0, 2).map((u) => (
            <span
              key={`u-${u}`}
              className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 max-w-[92px] truncate"
            >
              <GitBranch className="h-2.5 w-2.5 shrink-0 opacity-70" />
              <span className="truncate">{u}</span>
            </span>
          ))}
          {dirs.length + uens.length >
            Math.min(dirs.length, 2) + Math.min(uens.length, 2) && (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[9px] font-bold text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300">
              +
              {dirs.length +
                uens.length -
                (Math.min(dirs.length, 2) + Math.min(uens.length, 2))}
            </span>
          )}
        </div>
      </div>

      {/* Rodapé Corporativo */}
      <div className="flex items-center justify-between gap-2 border-t border-zinc-100 bg-zinc-50/70 px-3 py-2 text-[10px] text-zinc-500 dark:border-zinc-900 dark:bg-zinc-900/40 dark:text-zinc-400">
        <span className="inline-flex items-center gap-1 truncate min-w-0">
          <Link2 className="h-3 w-3 shrink-0 opacity-70" />
          <span className="truncate">
            {member?.superiorNome
              ? `Rep.: ${member.superiorNome}`
              : dirs[0] || "Estrutura"}
          </span>
        </span>

        {member?.subordinadosCount > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-zinc-900/5 px-1.5 py-0.5 font-semibold text-zinc-700 dark:bg-zinc-100/10 dark:text-zinc-300">
            <Users className="h-2.5 w-2.5" />
            {member.subordinadosCount}
          </span>
        )}
      </div>

      {member?.isDimmed && (
        <div className="pointer-events-none absolute inset-0 z-30 bg-white/65 dark:bg-zinc-950/65" />
      )}
    </div>
  );
}
