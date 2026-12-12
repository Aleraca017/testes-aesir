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
  Briefcase,
  Truck,
  Car,
  ArrowDownAZ,
  RefreshCw,
  CheckCircle2,
  Search,
  ChevronRight,
  Sparkles,
  Clock,
  Building2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const POPULAR_VEICULOS = {
  CHEVROLET: ["ONIX", "TRACKER", "S10", "SPIN", "CRUZE"],
  DAF: ["XF 530", "CF 410"],
  FIAT: ["STRADA", "ARGO", "MOBI", "TORO", "UNO", "FIORINO"],
  FORD: ["RANGER", "KA", "CARGO"],
  HONDA: ["CG 160", "BIZ 125", "CIVIC", "HR-V"],
  HYUNDAI: ["HB20", "CRETA", "HR"],
  IVECO: ["DAILY", "TECTOR", "STRALIS", "S-WAY"],
  JEEP: ["COMPASS", "RENEGADE"],
  "MERCEDES-BENZ": ["ACTROS", "AXOR", "ATEGO", "ACCELO", "SPRINTER"],
  NISSAN: ["KICKS", "FRONTIER", "VERSA"],
  PEUGEOT: ["208", "2008", "PARTNER"],
  RENAULT: ["KWID", "SANDERO", "MASTER"],
  SCANIA: ["R 450", "R 540", "G 410"],
  TOYOTA: ["HILUX", "COROLLA", "YARIS"],
  VOLKSWAGEN: ["GOL", "POLO", "T-CROSS", "SAVEIRO", "NIVUS", "DELIVERY"],
  VOLVO: ["FH 540", "FH 460", "VM 270"],
  YAMAHA: ["FAZER 250", "CROSSER 150", "FACTOR 150"],
};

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
    id: "modalidade",
    key: "modalidade",
    label: "Modalidade",
    description: "Modalidades de atendimento ou contratação.",
    placeholder: "Ex.: ASSOCIAÇÃO, SEGURADORA, FROTA...",
    icon: Briefcase,
  },
  {
    id: "tipoVeiculo",
    key: "tipoVeiculo",
    label: "Tipo de Veículo",
    description: "Categorias de veículos envolvidos na sindicância.",
    placeholder: "Ex.: LEVE, PESADO, MOTO, UTILITÁRIO...",
    icon: Truck,
  },
  {
    id: "marcasModelos",
    label: "Marcas e Modelos",
    description:
      "Selecione uma marca para gerenciar os modelos atrelados a ela.",
    icon: Car,
    isVehiclePair: true,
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

const PRAZO_PRESETS = [15, 20, 30 ];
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
  modalidade: [],
  tipoVeiculo: [],
  marcaVeiculo: [],
  modeloVeiculo: {},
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
    mergeUniqueItems([], Array.isArray(arr) ? arr.filter((v) => typeof v === "string") : []).nextList;

  const marcaVeiculo = normalizeList(cfg.marcaVeiculo);
  const marcaByLower = new Map(
    marcaVeiculo.map((m) => [m.toLocaleLowerCase("pt-BR"), m])
  );

  const modeloVeiculo = {};
  if (
    cfg.modeloVeiculo &&
    typeof cfg.modeloVeiculo === "object" &&
    !Array.isArray(cfg.modeloVeiculo)
  ) {
    for (const [rawMarca, rawModelos] of Object.entries(cfg.modeloVeiculo)) {
      if (typeof rawMarca !== "string") continue;
      const canonicalMarca = marcaByLower.get(
        rawMarca.trim().toLocaleLowerCase("pt-BR")
      );
      if (!canonicalMarca) continue;
      const modelos = normalizeList(rawModelos);
      if (modelos.length > 0) {
        modeloVeiculo[canonicalMarca] = modelos;
      }
    }
  }

  return {
    tipoEvento: normalizeList(cfg.tipoEvento),
    modalidade: normalizeList(cfg.modalidade),
    tipoVeiculo: normalizeList(cfg.tipoVeiculo),
    marcaVeiculo,
    modeloVeiculo,
  };
}

function ListEditorColumn({
  title,
  badgeKey,
  placeholder,
  items,
  disabled,
  emptyMessage,
  selectedItem,
  onSelectItem,
  renderItemExtra,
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
              filteredItems.map((item, idx) => {
                const isSelected = Boolean(onSelectItem) && selectedItem === item;
                return (
                  <TableRow
                    key={item}
                    onClick={onSelectItem ? () => onSelectItem(item) : undefined}
                    className={cn(
                      "border-zinc-100 dark:border-zinc-800/80 transition-colors",
                      onSelectItem && "cursor-pointer",
                      isSelected
                        ? "bg-red-500/10 dark:bg-red-500/15"
                        : "hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                    )}
                  >
                    <TableCell className="font-mono text-xs text-zinc-400">
                      {String(idx + 1).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "font-medium",
                            isSelected
                              ? "text-red-700 dark:text-red-300 font-semibold"
                              : "text-zinc-900 dark:text-zinc-100"
                          )}
                        >
                          {item}
                        </span>
                        {renderItemExtra ? renderItemExtra(item) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={disabled}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(item);
                        }}
                        aria-label={`Remover ${item}`}
                        className="h-7 w-7 text-zinc-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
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

  const [clientesSindicancia, setClientesSindicancia] = useState([]);
  const [clientesLoaded, setClientesLoaded] = useState(false);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [prazosDraft, setPrazosDraft] = useState({});
  const [savedPrazos, setSavedPrazos] = useState({});

  const [activeId, setActiveId] = useState(NAV_SECTIONS[0].id);
  const [selectedMarca, setSelectedMarca] = useState("");

  const applyLoadedConfig = useCallback((data) => {
    const loaded = {
      ...EMPTY_CONFIG,
      ...(data?.config || {}),
      modeloVeiculo:
        data?.config?.modeloVeiculo &&
        typeof data.config.modeloVeiculo === "object" &&
        !Array.isArray(data.config.modeloVeiculo)
          ? data.config.modeloVeiculo
          : {},
    };
    const normalized = normalizeConfigUpperCase(loaded);
    setConfig(normalized);
    setSavedSnapshot(JSON.stringify(loaded));
    setUpdatedAt(data?.updatedAt || null);
    setSelectedMarca((prev) => {
      const upperPrev = prev ? prev.trim().toLocaleUpperCase("pt-BR") : "";
      return upperPrev && normalized.marcaVeiculo.includes(upperPrev)
        ? upperPrev
        : normalized.marcaVeiculo[0] || "";
    });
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
      if (sectionId === "prazoClientes" && !clientesLoaded && !loadingClientes) {
        loadClientes();
      }
    },
    [clientesLoaded, loadingClientes, loadClientes]
  );

  const handleReload = async () => {
    if (clientesLoaded || activeId === "prazoClientes") {
      await Promise.all([loadConfig(), loadClientes()]);
    } else {
      await loadConfig();
    }
  };

  const activeSection = useMemo(
    () => NAV_SECTIONS.find((s) => s.id === activeId) || NAV_SECTIONS[0],
    [activeId]
  );

  const hasConfigChanges = useMemo(
    () => JSON.stringify(config) !== savedSnapshot,
    [config, savedSnapshot]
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

  const hasChanges = hasConfigChanges || hasPrazoChanges;

  const handleChangePrazo = useCallback((clienteId, value) => {
    setPrazosDraft((prev) => ({
      ...prev,
      [clienteId]: value,
    }));
  }, []);

  const totalModelos = useMemo(
    () =>
      Object.values(config.modeloVeiculo || {}).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      ),
    [config.modeloVeiculo]
  );

  const totalItems = useMemo(
    () =>
      (config.tipoEvento?.length || 0) +
      (config.modalidade?.length || 0) +
      (config.tipoVeiculo?.length || 0) +
      (config.marcaVeiculo?.length || 0) +
      totalModelos,
    [config, totalModelos]
  );

  const effectiveSelectedMarca = useMemo(() => {
    if (selectedMarca && config.marcaVeiculo.includes(selectedMarca)) {
      return selectedMarca;
    }
    return config.marcaVeiculo[0] || "";
  }, [selectedMarca, config.marcaVeiculo]);

  const handleAddArrayItems = (fieldKey, parts, label) => {
    const { nextList, added, ignored } = mergeUniqueItems(
      config[fieldKey] || [],
      parts
    );

    if (added > 0) {
      setConfig((prev) => ({ ...prev, [fieldKey]: nextList }));
      if (fieldKey === "marcaVeiculo" && !effectiveSelectedMarca) {
        setSelectedMarca(nextList[0] || "");
      }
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
    setConfig((prev) => {
      const nextArray = (prev[fieldKey] || []).filter(
        (item) => item !== valueToRemove
      );
      if (fieldKey !== "marcaVeiculo") {
        return { ...prev, [fieldKey]: nextArray };
      }

      const nextModelos = { ...(prev.modeloVeiculo || {}) };
      delete nextModelos[valueToRemove];
      return {
        ...prev,
        marcaVeiculo: nextArray,
        modeloVeiculo: nextModelos,
      };
    });
  };

  const handleSortArray = (fieldKey) => {
    setConfig((prev) => ({
      ...prev,
      [fieldKey]: [...(prev[fieldKey] || [])].sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      ),
    }));
  };

  const handleAddModelosToMarca = (parts) => {
    if (!effectiveSelectedMarca) return false;
    const current = config.modeloVeiculo?.[effectiveSelectedMarca] || [];
    const { nextList, added, ignored } = mergeUniqueItems(current, parts);

    if (added > 0) {
      setConfig((prev) => ({
        ...prev,
        modeloVeiculo: {
          ...(prev.modeloVeiculo || {}),
          [effectiveSelectedMarca]: nextList,
        },
      }));
      if (ignored > 0) {
        toast.info("Alguns modelos já existiam", {
          description: `${added} adicionado(s) em ${effectiveSelectedMarca}, ${ignored} duplicado(s) ignorado(s).`,
        });
      }
      return true;
    }

    toast.warning("Modelo já cadastrado", {
      description: `"${parts[0]}" já está atrelado à marca ${effectiveSelectedMarca}.`,
    });
    return false;
  };

  const handleRemoveModeloFromMarca = (modeloToRemove) => {
    if (!effectiveSelectedMarca) return;
    setConfig((prev) => {
      const nextList = (
        prev.modeloVeiculo?.[effectiveSelectedMarca] || []
      ).filter((m) => m !== modeloToRemove);
      const nextMap = { ...(prev.modeloVeiculo || {}) };
      if (nextList.length > 0) {
        nextMap[effectiveSelectedMarca] = nextList;
      } else {
        delete nextMap[effectiveSelectedMarca];
      }
      return { ...prev, modeloVeiculo: nextMap };
    });
  };

  const handleSortModelosFromMarca = () => {
    if (!effectiveSelectedMarca) return;
    setConfig((prev) => ({
      ...prev,
      modeloVeiculo: {
        ...(prev.modeloVeiculo || {}),
        [effectiveSelectedMarca]: [
          ...(prev.modeloVeiculo?.[effectiveSelectedMarca] || []),
        ].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" })),
      },
    }));
  };

  const handleAddPopularVehicles = () => {
    const popularMarcas = Object.keys(POPULAR_VEICULOS);
    const marcasRes = mergeUniqueItems(
      config.marcaVeiculo || [],
      popularMarcas
    );

    const nextModelosMap = { ...(config.modeloVeiculo || {}) };
    let totalModelosAdded = 0;

    for (const [marca, modelosPopulares] of Object.entries(POPULAR_VEICULOS)) {
      const res = mergeUniqueItems(nextModelosMap[marca] || [], modelosPopulares);
      if (res.added > 0) {
        totalModelosAdded += res.added;
      }
      nextModelosMap[marca] = res.nextList.sort((a, b) =>
        a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      );
    }

    if (marcasRes.added === 0 && totalModelosAdded === 0) {
      toast.info("Populares já cadastrados", {
        description:
          "Todas as marcas e modelos populares já estão cadastrados.",
      });
      return;
    }

    const sortedMarcas = marcasRes.nextList.sort((a, b) =>
      a.localeCompare(b, "pt-BR", { sensitivity: "base" })
    );

    setConfig((prev) => ({
      ...prev,
      marcaVeiculo: sortedMarcas,
      modeloVeiculo: nextModelosMap,
    }));

    if (!effectiveSelectedMarca && sortedMarcas.length > 0) {
      setSelectedMarca(sortedMarcas[0]);
    }

    toast.success("Populares adicionados", {
      description: `${marcasRes.added} marca(s) e ${totalModelosAdded} modelo(s) atrelados. Clique em Salvar Alterações para gravar.`,
    });
  };

  const handleSave = async () => {
    if (!hasConfigChanges && !hasPrazoChanges) return;

    const payload = {};
    const upperConfig = hasConfigChanges ? normalizeConfigUpperCase(config) : null;
    if (hasConfigChanges) payload.config = upperConfig;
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

      const description =
        hasConfigChanges && hasPrazoChanges
          ? "As opções de sindicância e os prazos dos clientes foram atualizados."
          : hasPrazoChanges
          ? `${Object.keys(changedClientesPrazos).length} prazo(s) de cliente atualizado(s).`
          : "As opções de abertura de sindicância foram atualizadas em um único documento.";

      toast.success("Configurações salvas", { description });
    } catch {
      toast.error("Falha de conexão", {
        description: "Erro ao enviar as configurações para o servidor.",
      });
    } finally {
      setSaving(false);
    }
  };

  const ActiveIcon = activeSection.icon;
  const modelosDaMarcaAtiva = effectiveSelectedMarca
    ? config.modeloVeiculo?.[effectiveSelectedMarca] || []
    : [];

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-[1440px] mx-auto">
      {/* Cabeçalho */}
      <motion.div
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
                ? ` Atualizado em ${new Date(updatedAt).toLocaleString(
                    "pt-BR",
                    {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }
                  )}`
                : ""}
              .
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            disabled={loading || loadingClientes || saving}
            className="border-zinc-200 dark:border-zinc-800"
          >
            <RefreshCw
              className={cn(
                "h-4 w-4 mr-2",
                (loading || loadingClientes) && "animate-spin"
              )}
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
        <aside className="lg:col-span-4 xl:col-span-3">
          <nav
            aria-label="Categorias de configuração"
            className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0"
          >
            {NAV_SECTIONS.map((section) => {
              const Icon = section.icon;
              const isActive = section.id === activeSection.id;
              const count = section.isClientDeadlines
                ? clientesLoaded
                  ? clientesSindicancia.length
                  : "—"
                : section.isVehiclePair
                ? (config.marcaVeiculo || []).length + totalModelos
                : (config[section.key] || []).length;

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => handleSelectSection(section.id)}
                  className={cn(
                    "group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-all shrink-0 lg:shrink border",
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
        <section className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 shadow-sm overflow-hidden">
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

                  {activeSection.isVehiclePair && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={handleAddPopularVehicles}
                      className="border-red-500/30 text-red-600 hover:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/15 self-start sm:self-auto"
                    >
                      <Sparkles className="h-4 w-4 mr-1.5" />
                      Adicionar Populares (BR)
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

                {activeSection.isClientDeadlines ? (
                  <ClientDeadlinesPanel
                    clientes={clientesSindicancia}
                    loading={loadingClientes}
                    saving={saving}
                    prazosDraft={prazosDraft}
                    savedPrazos={savedPrazos}
                    onChangePrazo={handleChangePrazo}
                  />
                ) : activeSection.isVehiclePair ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-100 dark:divide-zinc-800/90">
                    <ListEditorColumn
                      title="Marcas"
                      badgeKey="marcaVeiculo"
                      placeholder="Ex.: VOLKSWAGEN, FIAT... (use ;)"
                      items={config.marcaVeiculo || []}
                      disabled={saving}
                      selectedItem={effectiveSelectedMarca}
                      onSelectItem={setSelectedMarca}
                      renderItemExtra={(marca) => (
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                          {(config.modeloVeiculo?.[marca] || []).length} mod.
                        </span>
                      )}
                      onAdd={(parts) =>
                        handleAddArrayItems("marcaVeiculo", parts, "Marcas")
                      }
                      onRemove={(item) =>
                        handleRemoveArrayItem("marcaVeiculo", item)
                      }
                      onSort={() => handleSortArray("marcaVeiculo")}
                    />
                    <ListEditorColumn
                      title={
                        effectiveSelectedMarca
                          ? `Modelos — ${effectiveSelectedMarca}`
                          : "Modelos"
                      }
                      badgeKey="modeloVeiculo"
                      placeholder={
                        effectiveSelectedMarca
                          ? `Novo modelo para ${effectiveSelectedMarca} (use ;)`
                          : "Selecione ou crie uma marca primeiro"
                      }
                      items={modelosDaMarcaAtiva}
                      disabled={saving || !effectiveSelectedMarca}
                      emptyMessage={
                        effectiveSelectedMarca
                          ? `Nenhum modelo atrelado a ${effectiveSelectedMarca}.`
                          : "Crie ou selecione uma marca à esquerda para gerenciar seus modelos."
                      }
                      onAdd={handleAddModelosToMarca}
                      onRemove={handleRemoveModeloFromMarca}
                      onSort={handleSortModelosFromMarca}
                    />
                  </div>
                ) : (
                  <ListEditorColumn
                    title={activeSection.label}
                    badgeKey={activeSection.key}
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
