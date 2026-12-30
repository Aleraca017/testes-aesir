"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Building,
  Check,
  Search,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  getUsuarioClienteGroupKey,
  groupUsuariosByCliente,
} from "@/lib/usuarios-cliente-grouping";
import { cn } from "@/lib/utils";
import { normalizeSearchText } from "./grupos-acesso-route-utils";

const MAX_VISIBLE_CHIPS = 10;

export function GrupoAcessoMembersPicker({
  isClienteScope = false,
  usuariosDisponiveis = [],
  membros = [],
  currentGrupoId = null,
  membrosClienteSelectOptions = [],
  onToggleMembro,
  onToggleBatchMembers,
  onClearAllMembers,
}) {
  const [search, setSearch] = useState("");
  const [clienteFilter, setClienteFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [showAllChips, setShowAllChips] = useState(false);

  const membrosSet = useMemo(() => new Set(membros), [membros]);

  const selectedUsers = useMemo(
    () => usuariosDisponiveis.filter((u) => membrosSet.has(u.uid)),
    [usuariosDisponiveis, membrosSet]
  );

  const transferringUsers = useMemo(
    () =>
      selectedUsers.filter(
        (u) => u.grupoAcessoId && u.grupoAcessoId !== currentGrupoId
      ),
    [selectedUsers, currentGrupoId]
  );

  const clienteScopedUsers = useMemo(() => {
    if (!isClienteScope || !clienteFilter) return usuariosDisponiveis;
    return usuariosDisponiveis.filter(
      (u) => getUsuarioClienteGroupKey(u) === clienteFilter
    );
  }, [usuariosDisponiveis, isClienteScope, clienteFilter]);

  const statusCounts = useMemo(() => {
    let selecionados = 0;
    let semGrupo = 0;
    let outroGrupo = 0;

    for (const u of clienteScopedUsers) {
      if (membrosSet.has(u.uid)) selecionados += 1;
      if (!u.grupoAcessoId) {
        semGrupo += 1;
      } else if (u.grupoAcessoId !== currentGrupoId) {
        outroGrupo += 1;
      }
    }

    return {
      todos: clienteScopedUsers.length,
      selecionados,
      sem_grupo: semGrupo,
      outro_grupo: outroGrupo,
    };
  }, [clienteScopedUsers, membrosSet, currentGrupoId]);

  const filteredUsers = useMemo(() => {
    const term = normalizeSearchText(search);

    return clienteScopedUsers.filter((u) => {
      if (statusFilter === "selecionados" && !membrosSet.has(u.uid)) {
        return false;
      }
      if (statusFilter === "sem_grupo" && u.grupoAcessoId) {
        return false;
      }
      if (
        statusFilter === "outro_grupo" &&
        (!u.grupoAcessoId || u.grupoAcessoId === currentGrupoId)
      ) {
        return false;
      }

      if (!term) return true;
      return (
        normalizeSearchText(u.nome).includes(term) ||
        normalizeSearchText(u.email).includes(term) ||
        normalizeSearchText(u.cargo).includes(term) ||
        normalizeSearchText(u.clienteNome).includes(term) ||
        normalizeSearchText(u.grupoAcessoNome).includes(term)
      );
    });
  }, [clienteScopedUsers, search, statusFilter, membrosSet, currentGrupoId]);

  const groupedByCliente = useMemo(
    () => (isClienteScope ? groupUsuariosByCliente(filteredUsers) : []),
    [isClienteScope, filteredUsers]
  );

  const allFilteredSelected =
    filteredUsers.length > 0 &&
    filteredUsers.every((u) => membrosSet.has(u.uid));

  const visibleChips = showAllChips
    ? selectedUsers
    : selectedUsers.slice(0, MAX_VISIBLE_CHIPS);
  const hiddenChipsCount = Math.max(0, selectedUsers.length - MAX_VISIBLE_CHIPS);

  const statusTabs = [
    { id: "todos", label: "Todos", count: statusCounts.todos },
    {
      id: "selecionados",
      label: "Selecionados",
      count: statusCounts.selecionados,
    },
    { id: "sem_grupo", label: "Sem grupo", count: statusCounts.sem_grupo },
    {
      id: "outro_grupo",
      label: "Em outro grupo",
      count: statusCounts.outro_grupo,
    },
  ];

  const renderUserRow = (user) => {
    const isSelected = membrosSet.has(user.uid);
    const isInCurrentGroup =
      Boolean(currentGrupoId) && user.grupoAcessoId === currentGrupoId;
    const isInOtherGroup =
      Boolean(user.grupoAcessoId) && user.grupoAcessoId !== currentGrupoId;

    let groupBadge = null;
    if (isInCurrentGroup && isSelected) {
      groupBadge = (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
          Neste grupo
        </span>
      );
    } else if (isInCurrentGroup && !isSelected) {
      groupBadge = (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
          Será removido
        </span>
      );
    } else if (isInOtherGroup && isSelected) {
      groupBadge = (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300 max-w-[200px]">
          <ArrowRightLeft className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">
            Transferir de: {user.grupoAcessoNome || "outro grupo"}
          </span>
        </span>
      );
    } else if (isInOtherGroup) {
      groupBadge = (
        <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300 max-w-[200px]">
          <span className="truncate">
            Grupo: {user.grupoAcessoNome || "vinculado"}
          </span>
        </span>
      );
    } else {
      groupBadge = (
        <span className="inline-flex items-center rounded-md border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Sem grupo
        </span>
      );
    }

    return (
      <button
        key={user.uid}
        type="button"
        onClick={() => onToggleMembro(user.uid)}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-lg border p-2.5 text-left text-xs transition-all cursor-pointer",
          isSelected && isInOtherGroup
            ? "border-amber-500/50 bg-amber-500/5 text-zinc-950 dark:border-amber-500/40 dark:bg-amber-950/20 dark:text-zinc-100"
            : isSelected
            ? "border-zinc-900 bg-zinc-100/90 text-zinc-950 dark:border-zinc-400/60 dark:bg-zinc-900 dark:text-zinc-50"
            : "border-zinc-200/70 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800/80 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900/70"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-[11px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
            {(user.nome || user.email || "U").slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="font-semibold truncate max-w-full">
                {user.nome || user.email}
              </p>
              {groupBadge}
            </div>

            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="truncate">{user.email}</span>
              {(user.cargo || user.role) && (
                <>
                  <span>&bull;</span>
                  <span className="truncate">{user.cargo || user.role}</span>
                </>
              )}
              {!isClienteScope && user.clienteNome && (
                <>
                  <span>&bull;</span>
                  <span
                    className="font-medium truncate"
                    style={{ color: user.clienteCor || undefined }}
                  >
                    {user.clienteNome}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
            isSelected
              ? isInOtherGroup
                ? "border-amber-600 bg-amber-500 text-white"
                : "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
              : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
          )}
        >
          {isSelected && <Check className="h-3 w-3 stroke-[2.5]" />}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Faixa de chips dos usuários selecionados */}
      {selectedUsers.length > 0 && (
        <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800/90 dark:bg-zinc-900/40 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Selecionados ({selectedUsers.length})
            </span>
            <button
              type="button"
              onClick={onClearAllMembers}
              className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
            >
              Limpar todos
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleChips.map((u) => {
              const isTransfer =
                Boolean(u.grupoAcessoId) && u.grupoAcessoId !== currentGrupoId;
              return (
                <span
                  key={u.uid}
                  title={
                    isTransfer
                      ? `Será transferido de: ${u.grupoAcessoNome || "outro grupo"}`
                      : u.email
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-2.5 pr-1 text-[11px] font-medium max-w-[220px]",
                    isTransfer
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200"
                      : "border-zinc-300 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  )}
                >
                  {isTransfer && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                  )}
                  <span className="truncate">{u.nome || u.email}</span>
                  <button
                    type="button"
                    onClick={() => onToggleMembro(u.uid)}
                    aria-label={`Remover ${u.nome || u.email}`}
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })}

            {hiddenChipsCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllChips((prev) => !prev)}
                className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {showAllChips ? "Mostrar menos" : `+${hiddenChipsCount} mais`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Aviso de transferência de outro grupo */}
      {transferringUsers.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
          <ArrowRightLeft className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {transferringUsers.length}{" "}
              {transferringUsers.length === 1
                ? "usuário pertence"
                : "usuários pertencem"}{" "}
              a outro grupo e{" "}
              {transferringUsers.length === 1
                ? "será transferido"
                : "serão transferidos"}{" "}
              para este grupo ao salvar.
            </p>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
              {transferringUsers
                .slice(0, 3)
                .map(
                  (u) =>
                    `${u.nome || u.email} (${u.grupoAcessoNome || "outro grupo"})`
                )
                .join(", ")}
              {transferringUsers.length > 3
                ? ` e mais ${transferringUsers.length - 3}`
                : ""}
              .
            </p>
          </div>
        </div>
      )}

      {/* Filtros de status, cliente e busca */}
      <div className="space-y-2.5 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-3 dark:border-zinc-800/90 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            {statusTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                  statusFilter === tab.id
                    ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                )}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          {filteredUsers.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onToggleBatchMembers(
                  filteredUsers.map((u) => u.uid),
                  !allFilteredSelected
                )
              }
              className="h-7 px-2.5 text-[11px] shrink-0"
            >
              {allFilteredSelected
                ? `Desmarcar filtrados (${filteredUsers.length})`
                : `Marcar filtrados (${filteredUsers.length})`}
            </Button>
          )}
        </div>

        {isClienteScope ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <SearchableSelect
              value={clienteFilter}
              onValueChange={(val) => setClienteFilter(val || "")}
              options={membrosClienteSelectOptions}
              placeholder="Todos os clientes"
              searchPlaceholder="Buscar cliente..."
              emptyMessage="Nenhum cliente encontrado."
              clearOptionLabel="Todos os clientes"
              clearOptionValue=""
              allowClear
              icon={Building}
              className="h-9 text-xs bg-white dark:bg-zinc-950"
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
              <Input
                type="search"
                placeholder="Buscar por nome, e-mail, cargo ou grupo..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9 text-xs bg-white dark:bg-zinc-950"
              />
            </div>
          </div>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
            <Input
              type="search"
              placeholder="Buscar colaborador por nome, e-mail, cargo ou grupo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9 text-xs bg-white dark:bg-zinc-950"
            />
          </div>
        )}
      </div>

      {/* Lista de usuários */}
      {filteredUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-950 space-y-2">
          <Users className="h-6 w-6 text-zinc-400 mx-auto" />
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Nenhum usuário {isClienteScope ? "de cliente" : "interno"} encontrado
          </p>
          {(search || clienteFilter || statusFilter !== "todos") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setClienteFilter("");
                setStatusFilter("todos");
              }}
              className="h-7 text-xs mt-1"
            >
              Limpar filtros
            </Button>
          )}
        </div>
      ) : isClienteScope ? (
        <div className="space-y-3">
          {groupedByCliente.map((group) => {
            const uidsInGroup = group.usuarios.map((u) => u.uid);
            const selectedInGroup = uidsInGroup.filter((uid) =>
              membrosSet.has(uid)
            ).length;
            const allGroupSelected =
              uidsInGroup.length > 0 && selectedInGroup === uidsInGroup.length;

            return (
              <div
                key={group.key}
                className="rounded-xl border border-zinc-200/90 bg-zinc-50/40 dark:border-zinc-800/90 dark:bg-zinc-900/20 overflow-hidden"
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-zinc-100/80 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-900/80"
                  style={
                    group.color
                      ? { borderLeft: `3px solid ${group.color}` }
                      : undefined
                  }
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {group.color ? (
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: group.color }}
                      />
                    ) : (
                      <Building className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                    )}
                    <span className="truncate text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200">
                      {group.label}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-950/80 dark:text-zinc-300">
                      {selectedInGroup}/{uidsInGroup.length}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onToggleBatchMembers(uidsInGroup, !allGroupSelected)
                    }
                    className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                  >
                    {allGroupSelected
                      ? "Desmarcar empresa"
                      : "Selecionar empresa"}
                  </button>
                </div>

                <div className="p-2 space-y-1.5">
                  {group.usuarios.map(renderUserRow)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1.5">{filteredUsers.map(renderUserRow)}</div>
      )}
    </div>
  );
}
