"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  FileText,
  GitBranch,
  Layers,
  Loader2,
  MapPin,
  Save,
  ShieldAlert,
  Tag,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { UfCidadeSelect } from "@/components/ui/uf-cidade-select";
import { DateTimeCalendarPicker } from "@/components/ui/datetime-calendar-picker";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  getEffectiveTrilhaEtapas,
  getTiposConclusaoForOption,
  getStatusMacroConfig,
  normalizeGlobalStatus,
  isGlobalCancelledStatus,
  isGlobalSuspensoStatus,
} from "@/lib/solicitacao-trilha";
import { normalizeTicketAnalistas } from "@/lib/ticket-analistas";

function isoToSaoPauloDateTimeParts(isoStr) {
  if (!isoStr) return { dateValue: "", timeValue: "" };
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return { dateValue: "", timeValue: "" };
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(d);
    const get = (type) => parts.find((p) => p.type === type)?.value || "";
    const rawH = get("hour");
    const hour = rawH === "24" ? "00" : rawH;
    const dateValue = `${get("year")}-${get("month")}-${get("day")}`;
    const timeValue = `${hour.padStart(2, "0")}:${get("minute").padStart(2, "0")}`;
    return { dateValue, timeValue };
  } catch {
    const pad = (n) => String(n).padStart(2, "0");
    return {
      dateValue: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      timeValue: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  }
}

function saoPauloPartsToIso(dateValue, timeValue) {
  if (!dateValue) return "";
  const safeTime =
    typeof timeValue === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.test(timeValue)
      ? timeValue
      : "00:00";
  const candidate = new Date(`${dateValue}T${safeTime}:00-03:00`);
  return isNaN(candidate.getTime()) ? "" : candidate.toISOString();
}

const GLOBAL_STATUS_EXCEPTIONS = [
  {
    key: "global:suspenso",
    kind: "global",
    statusTicket: "suspenso",
    substatusId: "",
    statusMacro: "suspenso",
    label: "Suspenso",
    description: "Status global de exceção",
  },
  {
    key: "global:cancelado interno",
    kind: "global",
    statusTicket: "cancelado interno",
    substatusId: "",
    statusMacro: "cancelado interno",
    label: "Cancelado Interno",
    description: "Status global de exceção",
  },
  {
    key: "global:cancelado cliente",
    kind: "global",
    statusTicket: "cancelado cliente",
    substatusId: "",
    statusMacro: "cancelado cliente",
    label: "Cancelado Cliente",
    description: "Status global de exceção",
  },
];

function buildStatusOptionsForCategoria(categoriaObj) {
  const trilhaStatus = categoriaObj?.trilhaStatus || { ativa: false, etapas: [] };
  const effective = getEffectiveTrilhaEtapas(trilhaStatus);
  const options = [];
  let hasConcluido = false;

  for (const etapa of effective.etapas || []) {
    for (const opt of etapa.opcoes || []) {
      if (opt.statusMacro === "concluído") hasConcluido = true;
      const macroCfg = getStatusMacroConfig(opt.statusMacro);
      options.push({
        key: effective.isPersonalizada
          ? `sub:${opt.id}`
          : `std:${opt.ticketStatusValue || opt.statusMacro}`,
        kind: "option",
        statusTicket: effective.isPersonalizada
          ? opt.statusMacro
          : opt.ticketStatusValue || opt.statusMacro,
        substatusId: effective.isPersonalizada ? opt.id : "",
        statusMacro: opt.statusMacro,
        opcao: opt,
        isPersonalizada: effective.isPersonalizada,
        label: opt.nome,
        description: effective.isPersonalizada
          ? `Macro: ${macroCfg.label}`
          : "Fluxo padrão",
      });
    }
  }

  if (!hasConcluido) {
    options.push({
      key: "global:concluído",
      kind: "global",
      statusTicket: "concluído",
      substatusId: "",
      statusMacro: "concluído",
      label: "Concluído",
      description: "Finaliza a solicitação",
    });
  }

  return [...options, ...GLOBAL_STATUS_EXCEPTIONS];
}

function resolveCurrentStatusKey(ticket, statusOptions) {
  if (!ticket) return "";
  const normStatus = normalizeGlobalStatus(ticket.statusTicket || "pendente");
  if (isGlobalSuspensoStatus(normStatus)) return "global:suspenso";
  if (isGlobalCancelledStatus(normStatus)) return `global:${normStatus}`;
  if (ticket.substatusId) {
    const bySub = statusOptions.find(
      (o) => o.kind === "option" && o.substatusId === ticket.substatusId
    );
    if (bySub) return bySub.key;
  }
  const byStd = statusOptions.find(
    (o) => normalizeGlobalStatus(o.statusTicket) === normStatus
  );
  if (byStd) return byStd.key;
  return statusOptions[0]?.key || "";
}

function TicketAdminEditForm({
  ticket,
  ticketId,
  apiFetch,
  opcoes,
  opcoesError,
  onSaved,
  onToast,
  onClose,
}) {
  const initialParts = isoToSaoPauloDateTimeParts(ticket?.dataAbertura);
  const initialSolicId = ticket?.solicitacaoId || "";

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [titulo, setTitulo] = useState(() => ticket?.titulo || "");
  const [dateValue, setDateValue] = useState(() => initialParts.dateValue);
  const [timeValue, setTimeValue] = useState(() => initialParts.timeValue);
  const [clienteId, setClienteId] = useState(() => ticket?.clienteId || "");
  const [timeCliente, setTimeCliente] = useState(
    () => ticket?.timeCliente || ""
  );
  const [uf, setUf] = useState(() => ticket?.uf || "");
  const [cidade, setCidade] = useState(() => ticket?.cidade || "");
  const [diretoriaId, setDiretoriaId] = useState(
    () => ticket?.diretoriaId || ""
  );
  const [uenId, setUenId] = useState(() => ticket?.uenId || "");
  const [solicitacaoId, setSolicitacaoId] = useState(() => initialSolicId);
  const [statusKey, setStatusKey] = useState(() => {
    const catInicial =
      opcoes.categorias.find((c) => c.id === initialSolicId) || {
        id: initialSolicId,
        trilhaStatus: ticket?.trilhaStatusModelo || { ativa: false, etapas: [] },
      };
    const optsInicial = buildStatusOptionsForCategoria(catInicial);
    return resolveCurrentStatusKey(ticket, optsInicial);
  });
  const [statusConclusao, setStatusConclusao] = useState(
    () => ticket?.statusConclusao || ""
  );
  const [analistasUids, setAnalistasUids] = useState(() =>
    normalizeTicketAnalistas(ticket)
      .map((a) => a.uid)
      .filter(Boolean)
  );
  const [respostas, setRespostas] = useState(() =>
    Array.isArray(ticket?.respostas)
      ? ticket.respostas.map((r) => ({ ...r }))
      : []
  );

  // Categoria selecionada atualmente (usa catálogo se carregado, ou fallback do próprio ticket)
  const categoriaSelecionada = useMemo(() => {
    const found = opcoes.categorias.find((c) => c.id === solicitacaoId);
    if (found) return found;
    if (ticket && solicitacaoId === ticket.solicitacaoId) {
      return {
        id: ticket.solicitacaoId,
        nome: ticket.solicitacaoNome || ticket.categoria,
        tiposConclusao: ticket.tiposConclusaoModelo || [],
        trilhaStatus: ticket.trilhaStatusModelo || { ativa: false, etapas: [] },
        tiposConclusaoSubstatus: ticket.tiposConclusaoSubstatusModelo || {},
      };
    }
    return null;
  }, [opcoes.categorias, solicitacaoId, ticket]);

  const statusOptions = useMemo(
    () => buildStatusOptionsForCategoria(categoriaSelecionada),
    [categoriaSelecionada]
  );

  const clienteSelecionado = useMemo(
    () => opcoes.clientes.find((c) => c.id === clienteId) || null,
    [opcoes.clientes, clienteId]
  );

  const clienteOptions = useMemo(() => {
    const list = opcoes.clientes.map((c) => ({
      value: c.id,
      label: c.nome,
      color: c.corSistema || "#3b82f6",
    }));
    if (
      ticket?.clienteId &&
      !list.some((item) => item.value === ticket.clienteId)
    ) {
      list.unshift({
        value: ticket.clienteId,
        label: ticket.clienteNome || ticket.clienteId,
        color: ticket.clienteCor || "#3b82f6",
      });
    }
    return list;
  }, [opcoes.clientes, ticket]);

  const diretoriaOptions = useMemo(() => {
    const list = opcoes.diretorias.map((d) => ({
      value: d.id,
      label: d.nome,
    }));
    if (
      ticket?.diretoriaId &&
      !list.some((item) => item.value === ticket.diretoriaId)
    ) {
      list.unshift({
        value: ticket.diretoriaId,
        label: ticket.diretoriaNome || ticket.diretoriaId,
      });
    }
    return list;
  }, [opcoes.diretorias, ticket]);

  const uenOptions = useMemo(() => {
    const filtradas = diretoriaId
      ? opcoes.uens.filter((u) => !u.diretoriaId || u.diretoriaId === diretoriaId)
      : opcoes.uens;
    const list = filtradas.map((u) => ({
      value: u.id,
      label: u.nome,
    }));
    if (uenId && !list.some((item) => item.value === uenId)) {
      const anyFound = opcoes.uens.find((u) => u.id === uenId);
      if (anyFound) {
        list.unshift({ value: anyFound.id, label: anyFound.nome });
      } else if (ticket?.uenId === uenId) {
        list.unshift({
          value: ticket.uenId,
          label: ticket.uenNome || ticket.uenId,
        });
      }
    }
    return list;
  }, [opcoes.uens, diretoriaId, uenId, ticket]);

  const categoriaOptions = useMemo(() => {
    const list = opcoes.categorias.map((c) => ({
      value: c.id,
      label: c.nome,
    }));
    if (
      ticket?.solicitacaoId &&
      !list.some((item) => item.value === ticket.solicitacaoId)
    ) {
      list.unshift({
        value: ticket.solicitacaoId,
        label: ticket.solicitacaoNome || ticket.categoria || ticket.solicitacaoId,
      });
    }
    return list;
  }, [opcoes.categorias, ticket]);

  const selectedStatusOption = useMemo(
    () => statusOptions.find((o) => o.key === statusKey) || null,
    [statusOptions, statusKey]
  );

  const tiposConclusaoOptions = useMemo(() => {
    if (!selectedStatusOption || !categoriaSelecionada) return [];
    const tipos =
      selectedStatusOption.kind === "option"
        ? getTiposConclusaoForOption({
            tiposConclusao: categoriaSelecionada.tiposConclusao,
            tiposConclusaoSubstatus:
              categoriaSelecionada.tiposConclusaoSubstatus,
            opcao: selectedStatusOption.opcao,
            isPersonalizada: selectedStatusOption.isPersonalizada,
          })
        : selectedStatusOption.statusMacro === "concluído"
        ? categoriaSelecionada.tiposConclusao || []
        : [];
    const baseList = Array.isArray(tipos)
      ? tipos.map((t) => ({ value: t, label: t }))
      : [];
    if (
      statusConclusao &&
      !baseList.some((item) => item.value === statusConclusao)
    ) {
      baseList.unshift({ value: statusConclusao, label: statusConclusao });
    }
    return baseList;
  }, [selectedStatusOption, categoriaSelecionada, statusConclusao]);

  const analistasMap = useMemo(() => {
    const map = new Map();
    for (const a of opcoes.analistas) {
      map.set(a.uid, a);
    }
    for (const a of normalizeTicketAnalistas(ticket)) {
      if (a.uid && !map.has(a.uid)) {
        map.set(a.uid, { uid: a.uid, nome: a.nome, email: "" });
      }
    }
    return map;
  }, [opcoes.analistas, ticket]);

  const analistasDisponiveisOptions = useMemo(() => {
    const selectedSet = new Set(analistasUids);
    return Array.from(analistasMap.values())
      .filter((a) => !selectedSet.has(a.uid))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .map((a) => ({
        value: a.uid,
        label: a.nome,
        description: a.email || undefined,
      }));
  }, [analistasMap, analistasUids]);

  const handleCategoriaChange = (nextSolicId) => {
    const cleanId = nextSolicId || "";
    setSolicitacaoId(cleanId);
    const nextCat = opcoes.categorias.find((c) => c.id === cleanId);
    const nextOpts = buildStatusOptionsForCategoria(nextCat);
    setStatusKey((prevKey) => {
      if (nextOpts.some((o) => o.key === prevKey)) return prevKey;
      return nextOpts[0]?.key || "";
    });
    setStatusConclusao("");
  };

  const handleRespostaChange = (idx, value) => {
    setRespostas((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, resposta: value } : item))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || !ticketId) return;
    setFormError("");

    const cleanTitulo = titulo.trim();
    if (!cleanTitulo) {
      setFormError("O título da solicitação não pode ficar vazio.");
      return;
    }

    const isoDataAbertura = dateValue
      ? saoPauloPartsToIso(dateValue, timeValue)
      : "";
    if (dateValue && !isoDataAbertura) {
      setFormError("Data ou horário de abertura inválido.");
      return;
    }

    const chosenStatus = selectedStatusOption;

    const adminEdit = {
      titulo: cleanTitulo,
      ...(isoDataAbertura ? { dataAbertura: isoDataAbertura } : {}),
      ...(clienteId ? { clienteId } : {}),
      timeCliente: timeCliente.trim(),
      uf: uf || "",
      cidade: cidade.trim(),
      diretoriaId: diretoriaId || "",
      uenId: uenId || "",
      ...(solicitacaoId ? { solicitacaoId } : {}),
      ...(chosenStatus
        ? {
            statusTicket: chosenStatus.statusTicket,
            substatusId: chosenStatus.substatusId || "",
            statusConclusao:
              chosenStatus.statusMacro === "concluído"
                ? statusConclusao.trim() || null
                : null,
          }
        : {}),
      analistasUids,
      respostas,
    };

    setSaving(true);
    try {
      const res = await apiFetch(
        `/api/tickets/interno/tratativas/${encodeURIComponent(ticketId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ adminEdit }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(
          data?.error || "Não foi possível salvar as alterações da solicitação."
        );
        return;
      }

      if (data.ticket) {
        onSaved?.(data.ticket);
      }
      onToast?.("Dados da solicitação atualizados com sucesso!");
      onClose?.();
    } catch {
      setFormError("Erro de conexão ao salvar alterações.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex-1 flex flex-col gap-5 py-5"
    >
            {(opcoesError || formError) && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                {formError || opcoesError}
              </div>
            )}

            {/* Seção 1: Identificação */}
            <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-amber-500" />
                Identificação
              </h3>

              <div className="space-y-1.5">
                <Label htmlFor="admin-edit-titulo" className="text-xs">
                  Título da solicitação *
                </Label>
                <Input
                  id="admin-edit-titulo"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Informe o título..."
                  className="text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-amber-500" />
                  Data e hora de abertura
                </Label>
                <DateTimeCalendarPicker
                  id="admin-edit-data-abertura"
                  dateValue={dateValue}
                  timeValue={timeValue}
                  onChangeDate={setDateValue}
                  onChangeTime={setTimeValue}
                  placeholder="Selecionar data e hora de abertura..."
                  accent="amber"
                />
              </div>
            </section>

            {/* Seção 2: Cliente e Localização */}
            <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-amber-500" />
                Cliente &amp; Localização
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Cliente</Label>
                  <SearchableSelect
                    value={clienteId}
                    onValueChange={(val) => {
                      setClienteId(val || "");
                    }}
                    options={clienteOptions}
                    placeholder="Selecione o cliente..."
                    searchPlaceholder="Buscar cliente..."
                    emptyMessage="Nenhum cliente encontrado."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Time do cliente</Label>
                  {clienteSelecionado &&
                  Array.isArray(clienteSelecionado.times) &&
                  clienteSelecionado.times.length > 0 ? (
                    <SearchableSelect
                      value={timeCliente}
                      onValueChange={(val) => setTimeCliente(val || "")}
                      options={[
                        ...clienteSelecionado.times.map((t) => ({
                          value: t,
                          label: t,
                        })),
                        ...(timeCliente &&
                        !clienteSelecionado.times.includes(timeCliente)
                          ? [{ value: timeCliente, label: timeCliente }]
                          : []),
                      ]}
                      allowClear
                      clearOptionLabel="Nenhum time"
                      placeholder="Selecione o time..."
                      searchPlaceholder="Buscar time..."
                    />
                  ) : (
                    <Input
                      value={timeCliente}
                      onChange={(e) => setTimeCliente(e.target.value)}
                      placeholder="Opcional"
                      className="text-sm"
                    />
                  )}
                </div>
              </div>

              <div className="pt-1">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mb-2">
                  <MapPin className="h-3 w-3 text-amber-500" />
                  Cidade e Estado (UF)
                </div>
                <UfCidadeSelect
                  uf={uf}
                  cidade={cidade}
                  onUfChange={setUf}
                  onCidadeChange={setCidade}
                />
              </div>
            </section>

            {/* Seção 3: Estrutura Organizacional e Categoria */}
            <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-amber-500" />
                Estrutura &amp; Categoria
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Diretoria</Label>
                  <SearchableSelect
                    value={diretoriaId}
                    onValueChange={(val) => {
                      const nextDir = val || "";
                      setDiretoriaId(nextDir);
                      if (nextDir && uenId) {
                        const uenObj = opcoes.uens.find((u) => u.id === uenId);
                        if (uenObj?.diretoriaId && uenObj.diretoriaId !== nextDir) {
                          setUenId("");
                        }
                      }
                    }}
                    options={diretoriaOptions}
                    allowClear
                    clearOptionLabel="Sem diretoria"
                    placeholder="Selecione a diretoria..."
                    searchPlaceholder="Buscar diretoria..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">UEN</Label>
                  <SearchableSelect
                    value={uenId}
                    onValueChange={(val) => setUenId(val || "")}
                    options={uenOptions}
                    allowClear
                    clearOptionLabel="Sem UEN"
                    placeholder="Selecione a UEN..."
                    searchPlaceholder="Buscar UEN..."
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Categoria / Solicitação</Label>
                <SearchableSelect
                  value={solicitacaoId}
                  onValueChange={handleCategoriaChange}
                  options={categoriaOptions}
                  placeholder="Selecione a categoria..."
                  searchPlaceholder="Buscar categoria..."
                  icon={Tag}
                />
              </div>
            </section>

            {/* Seção 4: Status Atual (Edição Livre) */}
            <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-amber-500" />
                  Status Atual (Edição Livre)
                </h3>
                <span className="text-[10px] text-zinc-400">
                  Permite avançar ou retroceder qualquer etapa
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Status / Substatus</Label>
                  <SearchableSelect
                    value={statusKey}
                    onValueChange={(val) => {
                      const nextKey = val || "";
                      setStatusKey(nextKey);
                      const found = statusOptions.find((o) => o.key === nextKey);
                      if (!found || found.statusMacro !== "concluído") {
                        setStatusConclusao("");
                      }
                    }}
                    options={statusOptions.map((o) => ({
                      value: o.key,
                      label: o.label,
                      description: o.description,
                    }))}
                    placeholder="Selecione o status..."
                    searchPlaceholder="Buscar status..."
                  />
                </div>

                {selectedStatusOption?.statusMacro === "concluído" && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Tipo de conclusão</Label>
                    {tiposConclusaoOptions.length > 0 ? (
                      <SearchableSelect
                        value={statusConclusao}
                        onValueChange={(val) => setStatusConclusao(val || "")}
                        options={tiposConclusaoOptions}
                        allowClear
                        clearOptionLabel="Nenhum tipo"
                        placeholder="Selecione o tipo de conclusão..."
                        searchPlaceholder="Buscar tipo..."
                        icon={CheckCircle2}
                      />
                    ) : (
                      <Input
                        value={statusConclusao}
                        onChange={(e) => setStatusConclusao(e.target.value)}
                        placeholder="Opcional"
                        className="text-sm"
                      />
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Seção 5: Analistas Responsáveis */}
            <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-amber-500" />
                  Analistas Responsáveis ({analistasUids.length})
                </h3>
                {analistasUids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAnalistasUids([])}
                    className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Limpar todos
                  </button>
                )}
              </div>

              {analistasUids.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {analistasUids.map((aUid) => {
                    const info = analistasMap.get(aUid);
                    return (
                      <span
                        key={aUid}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                      >
                        <span className="truncate max-w-[200px]">
                          {info?.nome || aUid}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setAnalistasUids((prev) =>
                              prev.filter((id) => id !== aUid)
                            )
                          }
                          className="rounded hover:bg-red-500/20 hover:text-red-600 dark:hover:text-red-400 p-0.5 transition cursor-pointer"
                          title="Remover analista"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs italic text-zinc-500 dark:text-zinc-400">
                  Nenhum analista atribuído a este ticket.
                </p>
              )}

              <SearchableSelect
                value=""
                onValueChange={(val) => {
                  if (val && !analistasUids.includes(val)) {
                    setAnalistasUids((prev) => [...prev, val]);
                  }
                }}
                options={analistasDisponiveisOptions}
                placeholder="Adicionar analista..."
                searchPlaceholder="Buscar analista..."
                emptyMessage="Nenhum outro analista disponível."
                icon={UserPlus}
              />
            </section>

            {/* Seção 6: Dados Preenchidos da Solicitação (respostas) */}
            {respostas.length > 0 && (
              <section className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-amber-500" />
                  Dados da Solicitação ({respostas.length})
                </h3>

                <div className="space-y-3">
                  {respostas.map((item, idx) => {
                    const labelText =
                      item.pergunta || item.titulo || `Campo ${idx + 1}`;
                    const rawVal = Array.isArray(item.resposta)
                      ? item.resposta.join(", ")
                      : typeof item.resposta === "object" &&
                        item.resposta !== null
                      ? JSON.stringify(item.resposta)
                      : String(item.resposta ?? "");
                    const useTextarea =
                      item.tipoResposta === "texto_longo" ||
                      rawVal.length > 80 ||
                      rawVal.includes("\n");

                    return (
                      <div key={item.id || idx} className="space-y-1">
                        <Label className="text-xs text-zinc-700 dark:text-zinc-300">
                          {labelText}
                        </Label>
                        {useTextarea ? (
                          <textarea
                            rows={3}
                            value={rawVal}
                            onChange={(e) =>
                              handleRespostaChange(idx, e.target.value)
                            }
                            className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        ) : (
                          <Input
                            value={rawVal}
                            onChange={(e) =>
                              handleRespostaChange(idx, e.target.value)
                            }
                            className="text-sm"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Rodapé de ações */}
            <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-zinc-200/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 pt-4 pb-2 backdrop-blur-xs">
              <Button
                type="button"
                variant="outline"
                onClick={() => onClose?.()}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                Salvar alterações
              </Button>
            </div>
    </form>
  );
}

export function TicketAdminEditSheet({
  open,
  onOpenChange,
  ticket,
  ticketId,
  apiFetch,
  onSaved,
  onToast,
}) {
  const [loadingOpcoes, setLoadingOpcoes] = useState(false);
  const [opcoesError, setOpcoesError] = useState("");
  const [opcoesLoaded, setOpcoesLoaded] = useState(false);
  const [opcoes, setOpcoes] = useState({
    clientes: [],
    diretorias: [],
    uens: [],
    categorias: [],
    analistas: [],
  });

  // Carrega catálogos uma vez quando o modal abre
  useEffect(() => {
    if (!open || !ticketId || opcoesLoaded) return;
    let active = true;

    async function fetchAdminOpcoes() {
      setLoadingOpcoes(true);
      setOpcoesError("");
      try {
        const res = await apiFetch(
          `/api/tickets/interno/tratativas/${encodeURIComponent(
            ticketId
          )}?scope=admin-opcoes`
        );
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setOpcoesError(
            data?.error || "Não foi possível carregar as opções de edição."
          );
          return;
        }
        setOpcoes({
          clientes: Array.isArray(data.clientes) ? data.clientes : [],
          diretorias: Array.isArray(data.diretorias) ? data.diretorias : [],
          uens: Array.isArray(data.uens) ? data.uens : [],
          categorias: Array.isArray(data.categorias) ? data.categorias : [],
          analistas: Array.isArray(data.analistas) ? data.analistas : [],
        });
        setOpcoesLoaded(true);
      } catch {
        if (active) {
          setOpcoesError("Erro de conexão ao carregar opções de edição.");
        }
      } finally {
        if (active) setLoadingOpcoes(false);
      }
    }

    fetchAdminOpcoes();
    return () => {
      active = false;
    };
  }, [open, ticketId, apiFetch, opcoesLoaded]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        onClose={() => onOpenChange?.(false)}
        className="w-full sm:max-w-2xl lg:w-[min(94vw,46rem)] lg:max-w-3xl overflow-y-auto flex flex-col"
      >
        <SheetHeader className="border-b border-zinc-200/80 dark:border-zinc-800 pb-4">
          <SheetTitle className="flex items-center gap-2 text-base sm:text-lg">
            <ShieldAlert className="h-5 w-5 text-amber-500 shrink-0" />
            Edição Administrativa da Solicitação
          </SheetTitle>
          <SheetDescription className="text-xs">
            Ticket #{ticket?.id} • Permissão{" "}
            <code className="rounded bg-zinc-200/70 dark:bg-zinc-800 px-1 py-0.5 text-[11px] font-mono">
              admin_tickets_geral
            </code>
            . Altere livremente os dados para corrigir eventuais erros de
            preenchimento.
          </SheetDescription>
        </SheetHeader>

        {loadingOpcoes && !opcoesLoaded ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-zinc-500">
            <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
            <span className="text-xs font-medium">
              Carregando clientes, UENs, categorias e analistas...
            </span>
          </div>
        ) : open && ticket ? (
          <TicketAdminEditForm
            key={`${ticket.id}-${opcoesLoaded ? "loaded" : "fallback"}`}
            ticket={ticket}
            ticketId={ticketId}
            apiFetch={apiFetch}
            opcoes={opcoes}
            opcoesError={opcoesError}
            onSaved={onSaved}
            onToast={onToast}
            onClose={() => onOpenChange?.(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
