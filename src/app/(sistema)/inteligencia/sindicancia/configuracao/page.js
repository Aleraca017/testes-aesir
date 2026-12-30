"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Settings2,
  Plus,
  Trash2,
  Save,
  Loader2,
  AlertTriangle,
  ArrowDownAZ,
  RefreshCw,
  CheckCircle2,
  Search,
  ChevronRight,
  Clock,
  Building2,
  Users,
  X,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/sindicancia/configuracao";

const NAV_SECTIONS = [
  {
    id: "tipoEvento",
    key: "tipoEvento",
    label: "Tipo de Evento",
    description: "Classificações de ocorrência disponíveis na abertura.",
    placeholder: "Ex.: ACIDENTE, ROUBO, FURTO...",
    icon: AlertTriangle,
  },
  {
    id: "analistas",
    label: "Analistas de Sindicância",
    description:
      "Usuários da diretoria DIPS habilitados como analistas de sindicância.",
    icon: Users,
    isAnalistas: true,
  },
  {
    id: "prazoClientes",
    label: "Prazos por Cliente",
    description:
      "Defina o prazo em dias no módulo de sindicâncias de cada cliente contratante.",
    icon: Clock,
    isClientDeadlines: true,
  },
];

const PRAZO_PRESETS = [15, 20, 30];
const MAX_PRAZO_DIAS = 36500;

function parsePrazoInt(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number.parseInt(str, 10);
  if (!Number.isInteger(num) || num < 0 || num > MAX_PRAZO_DIAS) return null;
  return num;
}

const EMPTY_CONFIG = {
  tipoEvento: [],
};

function mergeUniqueItems(currentList, newValues) {
  const existingKeys = new Set(
    currentList.map((v) => v.toLocaleLowerCase("pt-BR"))
  );
  const nextList = [...currentList];
  let added = 0;
  let ignored = 0;

  for (const raw of newValues) {
    const val = raw.trim().toLocaleUpperCase("pt-BR");
    if (!val) continue;
    const normalized = val.toLocaleLowerCase("pt-BR");
    if (existingKeys.has(normalized)) {
      ignored += 1;
    } else {
      existingKeys.add(normalized);
      nextList.push(val);
      added += 1;
    }
  }

  return { nextList, added, ignored };
}

function normalizeConfigUpperCase(cfg = {}) {
  const normalizeList = (arr) =>
    mergeUniqueItems(
      [],
      Array.isArray(arr) ? arr.filter((v) => typeof v === "string") : []
    ).nextList;

  return {
    tipoEvento: normalizeList(cfg.tipoEvento),
  };
}

function getInitials(nome = "") {
  const parts = String(nome)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function areUidSetsEqual(listA = [], listB = []) {
  if (listA.length !== listB.length) return false;
  const setB = new Set(listB);
  return listA.every((uid) => setB.has(uid));
}

function ListEditorColumn({
  title,
  placeholder,
  items,
  disabled,
  emptyMessage,
  onAdd,
  onRemove,
  onSort,
}) {
  const [draft, setDraft] = useState("");
  const [filterText, setFilterText] = useState("");

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLocaleLowerCase("pt-BR");
    if (!q) return items;
    return items.filter((item) =>
      item.toLocaleLowerCase("pt-BR").includes(q)
    );
  }, [items, filterText]);

  const handleSubmit = () => {
    const parts = draft
      .split(/[;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const ok = onAdd(parts);
    if (ok) setDraft("");
  };

  return (
    <div className="flex flex-col min-w-0">
      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
            {title}
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/10 text-red-600 dark:text-red-400">
            {items.length}
          </span>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || items.length < 2}
          onClick={onSort}
          className="h-7 px-2 text-xs text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
        >
          <ArrowDownAZ className="h-3.5 w-3.5 mr-1" />
          A-Z
        </Button>
      </div>

      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/50 dark:bg-zinc-950/30 space-y-2.5">
        <div className="flex gap-2">
          <Input
            value={draft}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={placeholder}
            className="h-9 text-xs uppercase placeholder:normal-case bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
          />
          <Button
            type="button"
            size="sm"
            disabled={disabled || !draft.trim()}
            onClick={handleSubmit}
            className="h-9 px-3 bg-red-600 hover:bg-red-700 text-white shrink-0"
          >
            <Plus className="h-4 w-4 mr-1" />
            Adicionar
          </Button>
        </div>

        {items.length > 5 && (
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filtrar ${title.toLowerCase()}...`}
              className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
            />
          </div>
        )}
      </div>

      <div className="max-h-[420px] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/20">
              <TableHead className="w-12 text-xs">#</TableHead>
              <TableHead className="text-xs">Valor</TableHead>
              <TableHead className="w-20 text-right text-xs">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="h-32 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  {items.length === 0
                    ? emptyMessage || `Nenhum item em ${title}.`
                    : "Nenhum item corresponde ao filtro."}
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item, idx) => (
                <TableRow
                  key={item}
                  className="border-zinc-100 dark:border-zinc-800/80 transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                >
                  <TableCell className="font-mono text-xs text-zinc-400">
                    {String(idx + 1).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                      {item}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={disabled}
                      onClick={() => onRemove(item)}
                      aria-label={`Remover ${item}`}
                      className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function parseSci2Id(raw) {
  if (raw === "" || raw === null || raw === undefined) return null;
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number.parseInt(str, 10);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function AnalistasDipsPanel({
  usuarios,
  loading,
  saving,
  selectedUids,
  savedUids,
  analistasSci2,
  loadingSci2,
  sci2Draft,
  savedSci2,
  onToggleUid,
  onSelectMany,
  onRemoveMany,
  onChangeSci2Id,
}) {
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");

  const selectedSet = useMemo(() => new Set(selectedUids), [selectedUids]);
  const savedSet = useMemo(() => new Set(savedUids), [savedUids]);

  const sci2Options = useMemo(() => {
    const opts = analistasSci2.map((item) => ({
      value: String(item.value),
      label: item.label,
      description: `ID SCI2 #${item.value}`,
    }));
    const knownIds = new Set(analistasSci2.map((i) => i.value));
    for (const rawId of Object.values(sci2Draft)) {
      const id = parseSci2Id(rawId);
      if (id !== null && !knownIds.has(id)) {
        knownIds.add(id);
        opts.push({
          value: String(id),
          label: `Analista SCI2 #${id}`,
          description: "Vínculo salvo",
        });
      }
    }
    return opts;
  }, [analistasSci2, sci2Draft]);

  const selectedCount = useMemo(
    () => usuarios.filter((u) => selectedSet.has(u.uid)).length,
    [usuarios, selectedSet]
  );

  const filteredUsuarios = useMemo(() => {
    const q = filterText.trim().toLocaleLowerCase("pt-BR");
    return usuarios.filter((u) => {
      const isSelected = selectedSet.has(u.uid);
      if (statusFilter === "selecionados" && !isSelected) return false;
      if (statusFilter === "nao_selecionados" && isSelected) return false;

      if (!q) return true;
      return (
        (u.nome || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (u.email || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (u.cargo || "").toLocaleLowerCase("pt-BR").includes(q) ||
        (u.uenNome || "").toLocaleLowerCase("pt-BR").includes(q)
      );
    });
  }, [usuarios, filterText, statusFilter, selectedSet]);

  const allFilteredSelected =
    filteredUsuarios.length > 0 &&
    filteredUsuarios.every((u) => selectedSet.has(u.uid));

  if (loading) {
    return (
      <div className="h-[360px] flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin text-red-600 dark:text-red-400" />
        <span className="text-sm">
          Carregando usuários da diretoria DIPS...
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-w-0">
      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/50 dark:bg-zinc-950/30 flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Buscar por nome, e-mail, cargo ou UEN..."
              className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
              {[
                { id: "todos", label: "Todos" },
                { id: "selecionados", label: "Selecionados" },
                { id: "nao_selecionados", label: "Disponíveis" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                    statusFilter === tab.id
                      ? "bg-red-600 text-white"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
              {selectedCount}/{usuarios.length} selecionados
            </span>
          </div>
        </div>

        {filteredUsuarios.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center gap-2">
              <span>
                Exibindo {filteredUsuarios.length} usuário(s) da diretoria DIPS
              </span>
              {loadingSci2 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Carregando lista SCI2...
                </span>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                const uids = filteredUsuarios.map((u) => u.uid);
                if (allFilteredSelected) {
                  onRemoveMany(uids);
                } else {
                  onSelectMany(uids);
                }
              }}
              className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-500/10 dark:text-red-400 dark:hover:text-red-300"
            >
              {allFilteredSelected
                ? "Desmarcar visíveis"
                : "Selecionar visíveis"}
            </Button>
          </div>
        )}
      </div>

      <div className="pb-16">
        <Table>
          <TableHeader>
            <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/20">
              <TableHead className="w-12 text-xs">Ativo</TableHead>
              <TableHead className="text-xs">Colaborador</TableHead>
              <TableHead className="text-xs w-[260px]">
                Vínculo SCI2
              </TableHead>
              <TableHead className="w-24 text-right text-xs">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredUsuarios.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="h-40 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  {usuarios.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Users className="h-6 w-6 text-zinc-400" />
                      <span>
                        Nenhum usuário ativo encontrado na diretoria DIPS.
                      </span>
                    </div>
                  ) : (
                    "Nenhum usuário corresponde ao filtro."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              filteredUsuarios.map((usuario) => {
                const isSelected = selectedSet.has(usuario.uid);
                const wasSaved = savedSet.has(usuario.uid);
                const draftSci2Id = parseSci2Id(sci2Draft[usuario.uid]);
                const savedSci2Id = parseSci2Id(savedSci2[usuario.uid]);
                const isSci2Dirty = draftSci2Id !== savedSci2Id;
                const isDirty = isSelected !== wasSaved || isSci2Dirty;

                return (
                  <TableRow
                    key={usuario.uid}
                    onClick={() => !saving && onToggleUid(usuario.uid)}
                    className={cn(
                      "border-zinc-100 dark:border-zinc-800/80 transition-colors cursor-pointer select-none",
                      isDirty
                        ? "bg-amber-500/5 dark:bg-amber-500/10"
                        : isSelected
                        ? "bg-red-500/5 dark:bg-red-500/10 hover:bg-red-500/10 dark:hover:bg-red-500/15"
                        : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                    )}
                  >
                    <TableCell>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isSelected}
                        aria-label={`Selecionar ${usuario.nome} como analista de sindicância`}
                        disabled={saving}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleUid(usuario.uid);
                        }}
                        className={cn(
                          "h-5 w-5 rounded-md border flex items-center justify-center transition-colors disabled:opacity-50",
                          isSelected
                            ? "bg-red-600 border-red-600 text-white"
                            : "bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 hover:border-red-500/60"
                        )}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </button>
                    </TableCell>

                    <TableCell className="text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        {usuario.avatarUrl ? (
                          <img
                            src={usuario.avatarUrl}
                            alt={usuario.nome}
                            className="h-8 w-8 rounded-full object-cover shrink-0 border border-zinc-200 dark:border-zinc-700"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20 flex items-center justify-center text-[11px] font-semibold shrink-0">
                            {getInitials(usuario.nome)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                              {usuario.nome}
                            </span>
                            {usuario.uenNome && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                                {usuario.uenNome}
                              </span>
                            )}
                            {isDirty && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 shrink-0">
                                Alterado
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {[usuario.cargo, usuario.email]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell
                      className="text-xs"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="w-[240px]">
                        <SearchableSelect
                          value={
                            draftSci2Id !== null ? String(draftSci2Id) : ""
                          }
                          onValueChange={(nextVal) =>
                            onChangeSci2Id(usuario.uid, parseSci2Id(nextVal))
                          }
                          options={sci2Options}
                          placeholder={
                            loadingSci2
                              ? "Carregando SCI2..."
                              : isSelected
                              ? "Obrigatório vincular SCI2..."
                              : "Vincular analista SCI2..."
                          }
                          searchPlaceholder="Buscar analista no SCI2..."
                          emptyMessage="Nenhum analista encontrado no SCI2."
                          clearOptionLabel="Remover vínculo SCI2"
                          clearOptionValue=""
                          allowClear
                          loading={loadingSci2}
                          disabled={saving}
                          className={cn(
                            "h-8 text-xs",
                            isSelected && draftSci2Id === null
                              ? "border-red-500/70 dark:border-red-500/70"
                              : isSci2Dirty &&
                                "border-amber-500/60 dark:border-amber-500/60"
                          )}
                          popoverClassName="w-[280px]"
                        />
                      </div>
                    </TableCell>

                    <TableCell className="text-right text-xs">
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25">
                          Analista
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                          DIPS
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function ClientDeadlinesPanel({
  clientes,
  loading,
  saving,
  prazosDraft,
  savedPrazos,
  onChangePrazo,
}) {
  const [filterText, setFilterText] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");

  const configuredCount = useMemo(
    () =>
      clientes.filter((c) => parsePrazoInt(prazosDraft[c.id]) !== null).length,
    [clientes, prazosDraft]
  );

  const filteredClientes = useMemo(() => {
    const q = filterText.trim().toLocaleLowerCase("pt-BR");
    return clientes.filter((cliente) => {
      const prazoInt = parsePrazoInt(prazosDraft[cliente.id]);
      if (statusFilter === "definidos" && prazoInt === null) return false;
      if (statusFilter === "pendentes" && prazoInt !== null) return false;

      if (!q) return true;
      const matchNome = (cliente.nome || "").toLocaleLowerCase("pt-BR").includes(q);
      const matchSci2Nome = (cliente.sci2_cliNome || "")
        .toLocaleLowerCase("pt-BR")
        .includes(q);
      const matchSci2Id =
        Number.isInteger(cliente.sci2_cliId) &&
        String(cliente.sci2_cliId).includes(q);

      return matchNome || matchSci2Nome || matchSci2Id;
    });
  }, [clientes, filterText, statusFilter, prazosDraft]);

  if (loading) {
    return (
      <div className="h-[360px] flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin text-red-600 dark:text-red-400" />
        <span className="text-sm">
          Carregando clientes com sindicância contratada...
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-w-0">
      <div className="p-4 border-b border-zinc-100 dark:border-zinc-800/90 bg-zinc-50/50 dark:bg-zinc-950/30 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrar cliente por nome ou SCI2..."
            className="h-8 pl-8 text-xs bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 focus-visible:ring-red-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-0.5">
            {[
              { id: "todos", label: "Todos" },
              { id: "definidos", label: "Com prazo" },
              { id: "pendentes", label: "Sem prazo" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                  statusFilter === tab.id
                    ? "bg-red-600 text-white"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
            {configuredCount}/{clientes.length} definidos
          </span>
        </div>
      </div>

      <div className="max-h-[480px] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/20">
              <TableHead className="w-12 text-xs">#</TableHead>
              <TableHead className="text-xs">Cliente</TableHead>
              <TableHead className="text-xs text-right sm:text-left">
                Prazo de Sindicância (dias)
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredClientes.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="h-40 text-center text-xs text-zinc-500 dark:text-zinc-400"
                >
                  {clientes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Building2 className="h-6 w-6 text-zinc-400" />
                      <span>
                        Nenhum cliente possui o módulo de Sindicâncias ativo no momento.
                      </span>
                    </div>
                  ) : (
                    "Nenhum cliente corresponde ao filtro."
                  )}
                </TableCell>
              </TableRow>
            ) : (
              filteredClientes.map((cliente, idx) => {
                const draftRaw = prazosDraft[cliente.id] ?? "";
                const draftInt = parsePrazoInt(draftRaw);
                const savedInt = savedPrazos[cliente.id] ?? null;
                const isDirty = draftInt !== savedInt;

                return (
                  <TableRow
                    key={cliente.id}
                    className={cn(
                      "border-zinc-100 dark:border-zinc-800/80 transition-colors",
                      isDirty
                        ? "bg-amber-500/5 dark:bg-amber-500/10"
                        : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                    )}
                  >
                    <TableCell className="font-mono text-xs text-zinc-400">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>

                    <TableCell className="text-xs">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className="h-3 w-3 rounded-full shrink-0 ring-2 ring-white dark:ring-zinc-900 shadow-2xs"
                          style={{
                            backgroundColor: cliente.corSistema || "#3b82f6",
                          }}
                        />
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {cliente.nome}
                        </span>
                        {Number.isInteger(cliente.sci2_cliId) && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            SCI2 #{cliente.sci2_cliId}
                          </span>
                        )}
                        {isDirty && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                            Alterado
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-xs">
                      <div className="flex flex-wrap items-center justify-end sm:justify-start gap-2">
                        <div className="hidden md:flex items-center gap-1">
                          {PRAZO_PRESETS.map((dias) => {
                            const selected = draftInt === dias;
                            return (
                              <button
                                key={dias}
                                type="button"
                                disabled={saving}
                                onClick={() =>
                                  onChangePrazo(cliente.id, String(dias))
                                }
                                className={cn(
                                  "px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-50",
                                  selected
                                    ? "bg-red-600 text-white border-red-600"
                                    : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
                                )}
                              >
                                {dias}d
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div className="relative w-28">
                            <Input
                              type="text"
                              inputMode="numeric"
                              value={draftRaw}
                              disabled={saving}
                              placeholder="Ex.: 30"
                              aria-label={`Prazo em dias para ${cliente.nome}`}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, "");
                                if (!digits) {
                                  onChangePrazo(cliente.id, "");
                                  return;
                                }
                                const clamped = Math.min(
                                  Number.parseInt(digits, 10),
                                  MAX_PRAZO_DIAS
                                );
                                onChangePrazo(cliente.id, String(clamped));
                              }}
                              className={cn(
                                "h-8 pr-11 text-xs font-medium bg-white dark:bg-zinc-900 focus-visible:ring-red-500",
                                isDirty
                                  ? "border-amber-500/60"
                                  : "border-zinc-200 dark:border-zinc-800"
                              )}
                            />
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-zinc-400 dark:text-zinc-500">
                              dias
                            </span>
                          </div>

                          {draftRaw !== "" && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={saving}
                              onClick={() => onChangePrazo(cliente.id, "")}
                              aria-label={`Limpar prazo de ${cliente.nome}`}
                              className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export default function ConfiguracaoSindicanciaPage() {
  const { apiFetch } = useApiAuth();

  const [config, setConfig] = useState(EMPTY_CONFIG);
  const [savedSnapshot, setSavedSnapshot] = useState(
    JSON.stringify(EMPTY_CONFIG)
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatedAt, setUpdatedAt] = useState(null);

  const [usuariosDips, setUsuariosDips] = useState([]);
  const [analistasLoaded, setAnalistasLoaded] = useState(false);
  const [loadingAnalistas, setLoadingAnalistas] = useState(false);
  const [analistasDraft, setAnalistasDraft] = useState([]);
  const [savedAnalistas, setSavedAnalistas] = useState([]);

  const [analistasSci2, setAnalistasSci2] = useState([]);
  const [sci2Loaded, setSci2Loaded] = useState(false);
  const [loadingSci2, setLoadingSci2] = useState(false);
  const [sci2Draft, setSci2Draft] = useState({});
  const [savedSci2, setSavedSci2] = useState({});

  const [clientesSindicancia, setClientesSindicancia] = useState([]);
  const [clientesLoaded, setClientesLoaded] = useState(false);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [prazosDraft, setPrazosDraft] = useState({});
  const [savedPrazos, setSavedPrazos] = useState({});

  const [activeId, setActiveId] = useState(NAV_SECTIONS[0].id);

  const applyLoadedConfig = useCallback((data) => {
    const loaded = {
      ...EMPTY_CONFIG,
      ...(data?.config || {}),
    };
    const normalized = normalizeConfigUpperCase(loaded);
    setConfig(normalized);
    setSavedSnapshot(JSON.stringify(normalized));
    setUpdatedAt(data?.updatedAt || null);
  }, []);

  const loadConfig = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar configurações", {
            description:
              data?.error || "Não foi possível ler configurações",
          });
          return;
        }

        applyLoadedConfig(data);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível buscar as configurações no servidor.",
        });
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, applyLoadedConfig]
  );

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar configurações", {
            description:
              data?.error || "Não foi possível ler configurações",
          });
          return;
        }

        applyLoadedConfig(data);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível buscar as configurações no servidor.",
          });
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch, applyLoadedConfig]);

  const applyLoadedAnalistas = useCallback((data) => {
    const usuarios = Array.isArray(data?.usuarios) ? data.usuarios : [];
    const analistas = Array.isArray(data?.analistas)
      ? data.analistas.filter((uid) => typeof uid === "string" && uid.trim())
      : [];
    const validSet = new Set(usuarios.map((u) => u.uid));
    const filteredAnalistas = analistas.filter((uid) => validSet.has(uid));

    const nextSavedSci2 = {};
    const nextDraftSci2 = {};
    for (const u of usuarios) {
      const id = parseSci2Id(u.sindicanteIdSci2);
      nextSavedSci2[u.uid] = id;
      nextDraftSci2[u.uid] = id;
    }

    setUsuariosDips(usuarios);
    setSavedAnalistas(filteredAnalistas);
    setAnalistasDraft(filteredAnalistas);
    setSavedSci2(nextSavedSci2);
    setSci2Draft(nextDraftSci2);
    setAnalistasLoaded(true);
  }, []);

  const loadAnalistasSci2 = useCallback(async () => {
    setLoadingSci2(true);
    try {
      const response = await apiFetch(`${API_ENDPOINT}?scope=analistas-sci2`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao carregar analistas do SCI2", {
          description:
            data?.error ||
            "Não foi possível consultar a lista de analistas no SCI2.",
        });
        return;
      }

      setAnalistasSci2(
        Array.isArray(data?.analistasSci2) ? data.analistasSci2 : []
      );
      setSci2Loaded(true);
    } catch {
      toast.error("Falha de conexão", {
        description:
          "Não foi possível buscar a lista de analistas do SCI2 no servidor.",
      });
    } finally {
      setLoadingSci2(false);
    }
  }, [apiFetch]);

  const loadAnalistas = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingAnalistas(true);
      try {
        const response = await apiFetch(`${API_ENDPOINT}?scope=analistas`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar analistas", {
            description:
              data?.error ||
              "Não foi possível listar os usuários da diretoria DIPS.",
          });
          return;
        }

        applyLoadedAnalistas(data);
      } catch {
        toast.error("Falha de conexão", {
          description:
            "Não foi possível buscar os usuários da diretoria DIPS no servidor.",
        });
      } finally {
        setLoadingAnalistas(false);
      }
    },
    [apiFetch, applyLoadedAnalistas]
  );

  const applyLoadedClientes = useCallback((list) => {
    const safeList = Array.isArray(list) ? list : [];
    const nextSaved = {};
    const nextDraft = {};
    for (const cliente of safeList) {
      const prazo = Number.isInteger(cliente?.prazo) ? cliente.prazo : null;
      nextSaved[cliente.id] = prazo;
      nextDraft[cliente.id] = prazo !== null ? String(prazo) : "";
    }
    setClientesSindicancia(safeList);
    setSavedPrazos(nextSaved);
    setPrazosDraft(nextDraft);
    setClientesLoaded(true);
  }, []);

  const loadClientes = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingClientes(true);
      try {
        const response = await apiFetch(`${API_ENDPOINT}?scope=clientes`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          toast.error("Erro ao carregar clientes", {
            description:
              data?.error ||
              "Não foi possível listar clientes com sindicância contratada.",
          });
          return;
        }

        applyLoadedClientes(data?.clientes || []);
      } catch {
        toast.error("Falha de conexão", {
          description:
            "Não foi possível buscar os clientes com sindicância no servidor.",
        });
      } finally {
        setLoadingClientes(false);
      }
    },
    [apiFetch, applyLoadedClientes]
  );

  const handleSelectSection = useCallback(
    (sectionId) => {
      setActiveId(sectionId);
      if (sectionId === "analistas") {
        if (!analistasLoaded && !loadingAnalistas) {
          loadAnalistas();
        }
        if (!sci2Loaded && !loadingSci2) {
          loadAnalistasSci2();
        }
      }
      if (sectionId === "prazoClientes" && !clientesLoaded && !loadingClientes) {
        loadClientes();
      }
    },
    [
      analistasLoaded,
      loadingAnalistas,
      loadAnalistas,
      sci2Loaded,
      loadingSci2,
      loadAnalistasSci2,
      clientesLoaded,
      loadingClientes,
      loadClientes,
    ]
  );

  const handleReload = async () => {
    const tasks = [loadConfig()];
    if (analistasLoaded || activeId === "analistas") {
      tasks.push(loadAnalistas());
      tasks.push(loadAnalistasSci2());
    }
    if (clientesLoaded || activeId === "prazoClientes") {
      tasks.push(loadClientes());
    }
    await Promise.all(tasks);
  };

  const activeSection = useMemo(
    () => NAV_SECTIONS.find((s) => s.id === activeId) || NAV_SECTIONS[0],
    [activeId]
  );

  const hasConfigChanges = useMemo(
    () => JSON.stringify(config) !== savedSnapshot,
    [config, savedSnapshot]
  );

  const hasAnalistasChanges = useMemo(
    () => !areUidSetsEqual(analistasDraft, savedAnalistas),
    [analistasDraft, savedAnalistas]
  );

  const changedClientesPrazos = useMemo(() => {
    const changes = {};
    for (const cliente of clientesSindicancia) {
      const draftInt = parsePrazoInt(prazosDraft[cliente.id]);
      const savedVal = savedPrazos[cliente.id] ?? null;
      if (draftInt !== savedVal) {
        changes[cliente.id] = draftInt;
      }
    }
    return changes;
  }, [clientesSindicancia, prazosDraft, savedPrazos]);

  const hasPrazoChanges = useMemo(
    () => Object.keys(changedClientesPrazos).length > 0,
    [changedClientesPrazos]
  );

  const changedSci2Vinculos = useMemo(() => {
    const changes = {};
    for (const u of usuariosDips) {
      const draftId = parseSci2Id(sci2Draft[u.uid]);
      const savedId = parseSci2Id(savedSci2[u.uid]);
      if (draftId !== savedId) {
        changes[u.uid] = draftId;
      }
    }
    return changes;
  }, [usuariosDips, sci2Draft, savedSci2]);

  const hasSci2VinculosChanges = useMemo(
    () => Object.keys(changedSci2Vinculos).length > 0,
    [changedSci2Vinculos]
  );

  const hasChanges =
    hasConfigChanges ||
    hasAnalistasChanges ||
    hasSci2VinculosChanges ||
    hasPrazoChanges;

  const handleChangeSci2Id = useCallback((uid, sci2Id) => {
    setSci2Draft((prev) => ({
      ...prev,
      [uid]: sci2Id,
    }));
    if (sci2Id === null) {
      setAnalistasDraft((prev) => {
        if (!prev.includes(uid)) return prev;
        toast.info("Analista desmarcado", {
          description:
            "O vínculo com o SCI2 é obrigatório para manter o usuário como sindicante.",
        });
        return prev.filter((id) => id !== uid);
      });
    }
  }, []);

  const handleChangePrazo = useCallback((clienteId, value) => {
    setPrazosDraft((prev) => ({
      ...prev,
      [clienteId]: value,
    }));
  }, []);

  const handleToggleAnalista = useCallback(
    (uid) => {
      setAnalistasDraft((prev) => {
        if (prev.includes(uid)) {
          return prev.filter((id) => id !== uid);
        }
        const sci2Id = parseSci2Id(sci2Draft[uid]);
        if (sci2Id === null) {
          const user = usuariosDips.find((u) => u.uid === uid);
          toast.warning("Vínculo SCI2 obrigatório", {
            description: `Vincule "${
              user?.nome || "este usuário"
            }" a um analista do SCI2 antes de ativá-lo como sindicante.`,
          });
          return prev;
        }
        return [...prev, uid];
      });
    },
    [sci2Draft, usuariosDips]
  );

  const handleSelectManyAnalistas = useCallback(
    (uids) => {
      const elegiveis = [];
      let ignorados = 0;
      for (const uid of uids) {
        if (parseSci2Id(sci2Draft[uid]) !== null) {
          elegiveis.push(uid);
        } else {
          ignorados += 1;
        }
      }

      if (elegiveis.length === 0) {
        toast.warning("Vínculo SCI2 obrigatório", {
          description:
            "Nenhum usuário visível possui vínculo com um analista do SCI2.",
        });
        return;
      }

      setAnalistasDraft((prev) => {
        const next = new Set(prev);
        for (const uid of elegiveis) next.add(uid);
        return Array.from(next);
      });

      if (ignorados > 0) {
        toast.info("Seleção parcial", {
          description: `${elegiveis.length} selecionado(s). ${ignorados} ignorado(s) por falta de vínculo SCI2.`,
        });
      }
    },
    [sci2Draft]
  );

  const handleRemoveManyAnalistas = useCallback((uids) => {
    const toRemove = new Set(uids);
    setAnalistasDraft((prev) => prev.filter((id) => !toRemove.has(id)));
  }, []);

  const totalItems = useMemo(
    () => (config.tipoEvento?.length || 0),
    [config]
  );

  const handleAddArrayItems = (fieldKey, parts, label) => {
    const { nextList, added, ignored } = mergeUniqueItems(
      config[fieldKey] || [],
      parts
    );

    if (added > 0) {
      setConfig((prev) => ({ ...prev, [fieldKey]: nextList }));
      if (ignored > 0) {
        toast.info("Alguns itens já existiam", {
          description: `${added} adicionado(s), ${ignored} duplicado(s) ignorado(s).`,
        });
      }
      return true;
    }

    toast.warning("Item já cadastrado", {
      description: `"${parts[0]}" já faz parte de ${label}.`,
    });
    return false;
  };

  const handleRemoveArrayItem = (fieldKey, valueToRemove) => {
    setConfig((prev) => ({
      ...prev,
      [fieldKey]: (prev[fieldKey] || []).filter(
        (item) => item !== valueToRemove
      ),
    }));
  };

  const handleSortArray = (fieldKey) => {
    setConfig((prev) => ({
      ...prev,
      [fieldKey]: [...(prev[fieldKey] || [])].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      ),
    }));
  };

  const handleSave = async () => {
    if (!hasChanges) return;

    if (hasAnalistasChanges || hasSci2VinculosChanges) {
      const missingLink = analistasDraft.find(
        (uid) => parseSci2Id(sci2Draft[uid]) === null
      );
      if (missingLink) {
        const user = usuariosDips.find((u) => u.uid === missingLink);
        toast.error("Vínculo SCI2 obrigatório", {
          description: `Vincule "${
            user?.nome || "o usuário selecionado"
          }" a um analista do SCI2 antes de salvar.`,
        });
        return;
      }
    }

    const payload = {};
    const upperConfig = hasConfigChanges ? normalizeConfigUpperCase(config) : null;
    if (hasConfigChanges) payload.config = upperConfig;
    if (hasAnalistasChanges) payload.analistas = analistasDraft;
    if (hasSci2VinculosChanges) payload.usuariosSci2Vinculos = changedSci2Vinculos;
    if (hasPrazoChanges) payload.clientesPrazos = changedClientesPrazos;

    setSaving(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error("Erro ao salvar configurações", {
          description:
            data?.error || "Não foi possível atualizar configurações",
        });
        return;
      }

      if (hasConfigChanges) {
        applyLoadedConfig({
          config: data?.config || upperConfig,
          updatedAt: new Date().toISOString(),
        });
      }

      if (hasAnalistasChanges || hasSci2VinculosChanges) {
        const appliedAnalistas = Array.isArray(data?.updatedAnalistas)
          ? data.updatedAnalistas
          : analistasDraft;
        const appliedVinculos = data?.updatedVinculos || changedSci2Vinculos;
        const analistasSet = new Set(appliedAnalistas);

        if (hasAnalistasChanges) {
          setSavedAnalistas(appliedAnalistas);
          setAnalistasDraft(appliedAnalistas);
        }

        if (hasSci2VinculosChanges) {
          setSavedSci2((prev) => ({ ...prev, ...appliedVinculos }));
          setSci2Draft((prev) => ({ ...prev, ...appliedVinculos }));
        }

        setUsuariosDips((prev) =>
          prev.map((u) => ({
            ...u,
            ...(hasAnalistasChanges
              ? { sindicante: analistasSet.has(u.uid) }
              : {}),
            ...(hasSci2VinculosChanges &&
            Object.prototype.hasOwnProperty.call(appliedVinculos, u.uid)
              ? { sindicanteIdSci2: appliedVinculos[u.uid] }
              : {}),
          }))
        );
      }

      if (hasPrazoChanges) {
        const applied = data?.updatedPrazos || changedClientesPrazos;
        setSavedPrazos((prev) => ({ ...prev, ...applied }));
        setPrazosDraft((prev) => {
          const next = { ...prev };
          for (const [id, prazo] of Object.entries(applied)) {
            next[id] = Number.isInteger(prazo) ? String(prazo) : "";
          }
          return next;
        });
        setClientesSindicancia((prev) =>
          prev.map((cliente) =>
            Object.prototype.hasOwnProperty.call(applied, cliente.id)
              ? { ...cliente, prazo: applied[cliente.id] }
              : cliente
          )
        );
      }

      const parts = [];
      if (hasConfigChanges) parts.push("opções de sindicância");
      if (hasAnalistasChanges) parts.push("analistas da diretoria DIPS");
      if (hasSci2VinculosChanges)
        parts.push(
          `${Object.keys(changedSci2Vinculos).length} vínculo(s) SCI2`
        );
      if (hasPrazoChanges)
        parts.push(
          `${Object.keys(changedClientesPrazos).length} prazo(s) de cliente`
        );

      toast.success("Configurações salvas", {
        description: `Atualizado: ${parts.join(", ")}.`,
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar as configurações para o servidor.",
      });
    } finally {
      setSaving(false);
    }
  };

  const ActiveIcon = activeSection.icon;
  const isRefreshing =
    loading || loadingAnalistas || loadingSci2 || loadingClientes;

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1440px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
        data-tour="sindicancia-config-header"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="flex flex-col gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
            <Settings2 className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Configurações de Sindicância
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {updatedAt
                ? `Atualizado em ${new Date(updatedAt).toLocaleString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}.`
                : "Gerencie as opções, analistas e prazos de sindicância."}
            </p>
          </div>
        </div>

        <div
          data-tour="sindicancia-config-acoes"
          className="flex flex-wrap items-center gap-2"
        >
          {hasChanges ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-medium">
              Alterações não salvas
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Sincronizado ({totalItems})
            </span>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handleReload}
            disabled={isRefreshing || saving}
            className="border-zinc-200 dark:border-zinc-800"
          >
            <RefreshCw
              className={cn("h-4 w-4 mr-2", isRefreshing && "animate-spin")}
            />
            Recarregar
          </Button>

          <Button
            type="button"
            onClick={handleSave}
            disabled={loading || saving || !hasChanges}
            className="bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Salvando...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Salvar Alterações
              </>
            )}
          </Button>
        </div>
      </motion.div>

      {/* Layout Split-View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside
          data-tour="sindicancia-config-categorias"
          className="lg:col-span-4 xl:col-span-3"
        >
          <nav
            aria-label="Categorias de configuração"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          >
            {NAV_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = section.id === activeSection.id;
              const count = section.isAnalistas
                ? analistasLoaded
                  ? analistasDraft.length
                  : "—"
                : section.isClientDeadlines
                ? clientesLoaded
                  ? clientesSindicancia.length
                  : "—"
                : (config[section.key] || []).length;

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => handleSelectSection(section.id)}
                  className={cn(
                    "group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-all shrink-0 lg:shrink border cursor-pointer",
                    isActive
                      ? "bg-red-600/10 dark:bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30 font-semibold shadow-2xs"
                      : "bg-transparent border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        isActive
                          ? "text-red-600 dark:text-red-400"
                          : "text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300"
                      )}
                    />
                    <span className="truncate">{section.label}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-[11px] font-medium",
                        isActive
                          ? "bg-red-600 text-white"
                          : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {count}
                    </span>
                    <ChevronRight
                      className={cn(
                        "h-3.5 w-3.5 hidden lg:block transition-transform",
                        isActive
                          ? "text-red-600 dark:text-red-400 translate-x-0.5"
                          : "text-zinc-400 opacity-0 group-hover:opacity-100"
                      )}
                    />
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Painel Único */}
        <section
          data-tour="sindicancia-config-painel"
          className={cn(
            "lg:col-span-8 xl:col-span-9 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 shadow-sm",
            activeSection.isAnalistas ? "overflow-visible" : "overflow-hidden"
          )}
        >
          {loading ? (
            <div className="h-[420px] flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-6 w-6 animate-spin text-red-600 dark:text-red-400" />
              <span className="text-sm">Carregando configurações...</span>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
              >
                <div className="p-5 border-b border-zinc-100 dark:border-zinc-800/90 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-lg bg-red-600/10 dark:bg-red-500/15 border border-red-500/20 flex items-center justify-center shrink-0">
                      <ActiveIcon className="h-5 w-5 text-red-600 dark:text-red-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {activeSection.label}
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {activeSection.description}
                      </p>
                    </div>
                  </div>

                  {activeSection.isAnalistas && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loadingAnalistas || loadingSci2 || saving}
                      onClick={() => {
                        loadAnalistas();
                        loadAnalistasSci2();
                      }}
                      className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15 self-start sm:self-auto"
                    >
                      <RefreshCw
                        className={cn(
                          "h-4 w-4 mr-1.5",
                          (loadingAnalistas || loadingSci2) && "animate-spin"
                        )}
                      />
                      Atualizar Usuários
                    </Button>
                  )}

                  {activeSection.isClientDeadlines && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loadingClientes || saving}
                      onClick={() => loadClientes()}
                      className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15 self-start sm:self-auto"
                    >
                      <RefreshCw
                        className={cn(
                          "h-4 w-4 mr-1.5",
                          loadingClientes && "animate-spin"
                        )}
                      />
                      Atualizar Clientes
                    </Button>
                  )}
                </div>

                {activeSection.isAnalistas ? (
                  <AnalistasDipsPanel
                    usuarios={usuariosDips}
                    loading={loadingAnalistas}
                    saving={saving}
                    selectedUids={analistasDraft}
                    savedUids={savedAnalistas}
                    analistasSci2={analistasSci2}
                    loadingSci2={loadingSci2}
                    sci2Draft={sci2Draft}
                    savedSci2={savedSci2}
                    onToggleUid={handleToggleAnalista}
                    onSelectMany={handleSelectManyAnalistas}
                    onRemoveMany={handleRemoveManyAnalistas}
                    onChangeSci2Id={handleChangeSci2Id}
                  />
                ) : activeSection.isClientDeadlines ? (
                  <ClientDeadlinesPanel
                    clientes={clientesSindicancia}
                    loading={loadingClientes}
                    saving={saving}
                    prazosDraft={prazosDraft}
                    savedPrazos={savedPrazos}
                    onChangePrazo={handleChangePrazo}
                  />
                ) : (
                  <ListEditorColumn
                    title={activeSection.label}
                    placeholder={`${activeSection.placeholder} (separe múltiplos com ;)`}
                    items={config[activeSection.key] || []}
                    disabled={saving}
                    onAdd={(parts) =>
                      handleAddArrayItems(
                        activeSection.key,
                        parts,
                        activeSection.label
                      )
                    }
                    onRemove={(item) =>
                      handleRemoveArrayItem(activeSection.key, item)
                    }
                    onSort={() => handleSortArray(activeSection.key)}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </section>
      </div>
    </div>
  );
}
