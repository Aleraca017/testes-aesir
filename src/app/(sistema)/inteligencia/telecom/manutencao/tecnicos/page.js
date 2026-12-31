"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Phone,
  IdCard,
  KeyRound,
  ChevronLeft,
  ChevronRight,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const API_ENDPOINT = "/api/inteligencia/telecom/manutencao/tecnicos";
const PAGE_SIZE = 20;

const STATUS_TABS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "inativos", label: "Inativos" },
];

function formatDocumento(doc) {
  const clean = String(doc || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (!clean) return "—";
  if (/^\d{11}$/.test(clean)) {
    return `${clean.slice(0, 3)}.${clean.slice(3, 6)}.${clean.slice(
      6,
      9
    )}-${clean.slice(9)}`;
  }
  if (clean.length === 9) {
    return `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(
      5,
      8
    )}-${clean.slice(8)}`;
  }
  return clean;
}

function formatTelefoneDisplay(tel) {
  const digits = String(tel || "").replace(/\D/g, "");
  if (!digits) return "—";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return digits;
}

function formatTelefoneInput(val) {
  const digits = String(val || "").replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatDataBr(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

export default function ManutencaoTecnicosPage() {
  const { apiFetch } = useApiAuth();

  const [tecnicos, setTecnicos] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [statusTab, setStatusTab] = useState("todos");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Sheet de Criação / Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create");
  const [editingTecnico, setEditingTecnico] = useState(null);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [telefone, setTelefone] = useState("");
  const [chavePix, setChavePix] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const carregarTecnicos = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingList(true);
      try {
        const res = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error("Erro ao carregar técnicos", {
            description: data.error || "Não foi possível consultar os registros.",
          });
          return;
        }
        setTecnicos(data.tecnicos || []);
      } catch {
        toast.error("Falha de conexão");
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const res = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json();
        if (!isMounted) return;
        if (res.ok) {
          setTecnicos(data.tecnicos || []);
        } else {
          toast.error("Erro ao carregar técnicos", {
            description: data.error,
          });
        }
      } catch {
        if (isMounted) toast.error("Falha de conexão");
      } finally {
        if (isMounted) setLoadingList(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const handleOpenCreate = () => {
    setSheetMode("create");
    setEditingTecnico(null);
    setNome("");
    setDocumento("");
    setTelefone("");
    setChavePix("");
    setAtivo(true);
    setSheetOpen(true);
  };

  const handleOpenEdit = (tec) => {
    setSheetMode("edit");
    setEditingTecnico(tec);
    setNome(tec.nome || "");
    setDocumento(formatDocumento(tec.documento) === "—" ? "" : formatDocumento(tec.documento));
    setTelefone(formatTelefoneInput(tec.telefone));
    setChavePix(tec.chavePix || "");
    setAtivo(tec.ativo !== false);
    setSheetOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome.trim() || !documento.trim() || !telefone.trim()) {
      toast.error("Campos obrigatórios", {
        description: "Informe nome, documento e telefone do técnico.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(sheetMode === "edit" && editingTecnico?.id
          ? { id: editingTecnico.id }
          : {}),
        nome: nome.trim(),
        documento: documento.trim(),
        telefone: telefone.trim(),
        chavePix: chavePix.trim(),
        ativo,
      };

      const method = sheetMode === "edit" ? "PATCH" : "POST";
      const res = await apiFetch(API_ENDPOINT, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error("Erro ao salvar técnico", {
          description: data.error || "Não foi possível salvar os dados.",
        });
        return;
      }

      toast.success(
        sheetMode === "edit"
          ? "Técnico atualizado com sucesso"
          : "Técnico cadastrado com sucesso"
      );
      setSheetOpen(false);
      await carregarTecnicos({ silent: true });
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (tec) => {
    if (
      !window.confirm(
        `Deseja realmente excluir o técnico "${tec.nome}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setDeletingId(tec.id);
    try {
      const res = await apiFetch(
        `${API_ENDPOINT}?id=${encodeURIComponent(tec.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error("Erro ao excluir técnico", {
          description: data.error || "Não foi possível excluir.",
        });
        return;
      }
      toast.success("Técnico excluído");
      setTecnicos((prev) => prev.filter((t) => t.id !== tec.id));
    } catch {
      toast.error("Falha de conexão");
    } finally {
      setDeletingId(null);
    }
  };

  const kpis = useMemo(() => {
    let ativos = 0;
    let inativos = 0;
    for (const t of tecnicos) {
      if (t.ativo) ativos += 1;
      else inativos += 1;
    }
    return { total: tecnicos.length, ativos, inativos };
  }, [tecnicos]);

  const filtrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    const termoLimpo = termo.replace(/[^a-z0-9]/g, "");

    return tecnicos.filter((t) => {
      if (statusTab === "ativos" && !t.ativo) return false;
      if (statusTab === "inativos" && t.ativo) return false;
      if (!termo) return true;

      return (
        t.nome?.toLowerCase().includes(termo) ||
        (termoLimpo && t.documento?.toLowerCase().includes(termoLimpo)) ||
        (termoLimpo && t.telefone?.includes(termoLimpo)) ||
        t.chavePix?.toLowerCase().includes(termo)
      );
    });
  }, [tecnicos, statusTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginados = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtrados.slice(start, start + PAGE_SIZE);
  }, [filtrados, safePage]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-manutencao-tecnicos-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <span>Inteligência</span>
            <span>&bull;</span>
            <span>Telecom</span>
            <span>&bull;</span>
            <span>Manutenção</span>
            <span>&bull;</span>
            <span>Técnicos</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <Wrench className="h-5 w-5" />
            </span>
            Técnicos de Manutenção
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Cadastro e gerenciamento dos técnicos internos disponíveis como
            prestadores nos relatórios de manutenção.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => carregarTecnicos()}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="telecom-manutencao-tecnicos-new"
            onClick={handleOpenCreate}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Cadastrar Técnico
          </Button>
        </div>
      </motion.div>

      {/* KPIs */}
      <motion.div
        data-tour="telecom-manutencao-tecnicos-kpis"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">
                Total Cadastrados
              </p>
              <p className="text-2xl font-bold mt-1">{kpis.total}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Ativos</p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {kpis.ativos}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500">Inativos</p>
              <p className="text-2xl font-bold text-zinc-500 mt-1">
                {kpis.inativos}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-500/10 text-zinc-500">
              <XCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Tabela */}
      <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
        <CardHeader
          data-tour="telecom-manutencao-tecnicos-filters"
          className="pb-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
              {STATUS_TABS.map((tab) => {
                const active = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusTab(tab.id);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      "px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer",
                      active
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <Input
                type="search"
                placeholder="Buscar por nome, CPF/RG, telefone ou PIX..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent
          data-tour="telecom-manutencao-tecnicos-table"
          className="pt-0"
        >
          {loadingList ? (
            <div className="flex flex-col items-center justify-center py-16 text-zinc-500 gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
              <span className="text-xs">Carregando técnicos...</span>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
              <Wrench className="h-8 w-8 text-blue-500/70 mb-2" />
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Nenhum técnico encontrado
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                Clique em &ldquo;Cadastrar Técnico&rdquo; para adicionar um
                prestador.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
              <Table>
                <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Documento (CPF / RG)</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Chave PIX</TableHead>
                    <TableHead>Cadastrado em</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginados.map((tec) => {
                    const isDeleting = deletingId === tec.id;
                    return (
                      <TableRow key={tec.id}>
                        <TableCell className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {tec.nome}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                            <IdCard className="h-3.5 w-3.5 text-blue-500" />
                            {formatDocumento(tec.documento)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
                            <Phone className="h-3.5 w-3.5 text-zinc-400" />
                            {formatTelefoneDisplay(tec.telefone)}
                          </span>
                        </TableCell>
                        <TableCell>
                          {tec.chavePix ? (
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-zinc-700 dark:text-zinc-300">
                              <KeyRound className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                              <span className="truncate max-w-[200px]">
                                {tec.chavePix}
                              </span>
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-400">
                              Não informada
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-zinc-500">
                          {formatDataBr(tec.criadoEm)}
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                              tec.ativo
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                            )}
                          >
                            {tec.ativo ? "Ativo" : "Inativo"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title="Editar técnico"
                              onClick={() => handleOpenEdit(tec)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title="Excluir técnico"
                              disabled={isDeleting}
                              onClick={() => handleDelete(tec)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-500/10 dark:text-red-400"
                            >
                              {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {!loadingList && filtrados.length > PAGE_SIZE && (
            <div className="mt-4 flex items-center justify-between border-t border-zinc-200/70 pt-4 text-xs text-zinc-500 dark:border-zinc-800/70">
              <span>
                Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-8 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  className="h-8 text-xs"
                >
                  Próxima
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sheet de Cadastro / Edição */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <form onSubmit={handleSubmit} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                {sheetMode === "edit"
                  ? "Editar Técnico Interno"
                  : "Cadastrar Técnico Interno"}
              </SheetTitle>
              <SheetDescription>
                Preencha os dados do técnico interno. O documento é salvo sem
                pontuação e validado contra duplicidade.
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              <div className="space-y-1.5">
                <Label htmlFor="tec-int-nome">Nome Completo *</Label>
                <Input
                  id="tec-int-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Nome completo do técnico"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tec-int-doc">Documento (CPF ou RG) *</Label>
                <Input
                  id="tec-int-doc"
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                  placeholder="Ex: 123.456.789-00"
                  required
                />
                {documento.trim() && (
                  <p className="text-[11px] text-zinc-500">
                    Formatado: <strong>{formatDocumento(documento)}</strong>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tec-int-tel">Telefone *</Label>
                <Input
                  id="tec-int-tel"
                  value={telefone}
                  onChange={(e) =>
                    setTelefone(formatTelefoneInput(e.target.value))
                  }
                  placeholder="(11) 99999-9999"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tec-int-pix">Chave PIX</Label>
                <Input
                  id="tec-int-pix"
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  placeholder="CPF, telefone, e-mail ou chave aleatória"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Status do Cadastro</Label>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ativo}
                  onClick={() => setAtivo((v) => !v)}
                  className={cn(
                    "w-full flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold transition-colors cursor-pointer",
                    ativo
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                  )}
                >
                  <span>
                    {ativo
                      ? "Ativo (disponível nos relatórios)"
                      : "Inativo (oculto em novos relatórios)"}
                  </span>
                  <span
                    className={cn(
                      "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
                      ativo ? "bg-emerald-600" : "bg-zinc-400 dark:bg-zinc-700"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                        ativo ? "translate-x-4" : "translate-x-0.5"
                      )}
                    />
                  </span>
                </button>
              </div>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {sheetMode === "edit" ? "Salvar Alterações" : "Cadastrar Técnico"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
