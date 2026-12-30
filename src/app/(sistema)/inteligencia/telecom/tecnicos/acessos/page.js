"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  KeyRound,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  Clock,
  MapPin,
  Wrench,
  X,
  User,
  Calendar,
  ChevronLeft,
  ChevronRight,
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const API_ENDPOINT = "/api/inteligencia/telecom/tecnicos/acessos";

const TIPOS_CREDENCIAL = ["CA", "TTK", "TSK", "NTP", "Lista Vertis"];

const TIPOS_SERVICO = [
  "Manutenção Corretiva",
  "Manutenção Preventiva",
  "Implantação",
  "Vistoria",
  "Instalação",
  "Medição",
  "Limpeza",
  "Migração",
  "Remanejamento",
  "Readequação",
  "Swap",
];

function getNowDateTimeLocal() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

function formatDataHora(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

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

function formatTelefone(tel) {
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

const MESES_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const DIAS_SEMANA_PT = ["D", "S", "T", "Q", "Q", "S", "S"];

function DateTimePicker({
  value,
  onChange,
  id,
  onlyToday = false,
  minDate = null,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = React.useRef(null);

  const parsedDate = useMemo(() => {
    if (value) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  }, [value]);

  const [viewYear, setViewYear] = useState(() => parsedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsedDate.getMonth());

  useEscapeToClose(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
    };
  }, [open]);

  const commitDate = (d) => {
    const offsetMs = d.getTimezoneOffset() * 60000;
    onChange(new Date(d.getTime() - offsetMs).toISOString().slice(0, 16));
  };

  const handleSelectDay = (day) => {
    const next = new Date(parsedDate);
    next.setFullYear(viewYear, viewMonth, day);
    commitDate(next);
  };

  const handleTimeChange = (type, rawVal) => {
    const num = Number.parseInt(rawVal, 10);
    if (!Number.isFinite(num)) return;
    const next = new Date(parsedDate);
    if (type === "hour") {
      next.setHours(Math.max(0, Math.min(23, num)));
    } else {
      next.setMinutes(Math.max(0, Math.min(59, num)));
    }
    commitDate(next);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const today = new Date();

  const formattedDisplay = `${String(parsedDate.getDate()).padStart(
    2,
    "0"
  )}/${String(parsedDate.getMonth() + 1).padStart(
    2,
    "0"
  )}/${parsedDate.getFullYear()} • ${String(parsedDate.getHours()).padStart(
    2,
    "0"
  )}:${String(parsedDate.getMinutes()).padStart(2, "0")}`;

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        onClick={() => {
          if (!open) {
            setViewYear(parsedDate.getFullYear());
            setViewMonth(parsedDate.getMonth());
          }
          setOpen((v) => !v);
        }}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 shadow-xs transition-all hover:border-blue-500/50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 cursor-pointer",
          open && "ring-2 ring-blue-500/40 border-blue-500"
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-mono">{formattedDisplay}</span>
        </span>
        <Clock className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 right-0 sm:right-auto z-50 mt-2 w-full sm:w-72 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            {/* Header Mês / Ano */}
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                disabled={onlyToday}
                onClick={handlePrevMonth}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {MESES_PT[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                disabled={onlyToday}
                onClick={handleNextMonth}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 disabled:cursor-not-allowed dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Dias da semana */}
            <div className="grid grid-cols-7 gap-1 text-center mb-1">
              {DIAS_SEMANA_PT.map((d, i) => (
                <span
                  key={i}
                  className="text-[10px] font-semibold text-zinc-400 py-1"
                >
                  {d}
                </span>
              ))}
            </div>

            {/* Grade de dias */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {Array.from({ length: firstWeekday }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const isSelected =
                  parsedDate.getFullYear() === viewYear &&
                  parsedDate.getMonth() === viewMonth &&
                  parsedDate.getDate() === day;
                const isToday =
                  today.getFullYear() === viewYear &&
                  today.getMonth() === viewMonth &&
                  today.getDate() === day;

                let isDisabled = false;
                if (onlyToday && !isToday) {
                  isDisabled = true;
                } else if (minDate) {
                  const minD = new Date(minDate);
                  if (!Number.isNaN(minD.getTime())) {
                    const minDayStart = new Date(
                      minD.getFullYear(),
                      minD.getMonth(),
                      minD.getDate()
                    ).getTime();
                    const cellDayStart = new Date(
                      viewYear,
                      viewMonth,
                      day
                    ).getTime();
                    if (cellDayStart < minDayStart) isDisabled = true;
                  }
                }

                return (
                  <button
                    key={day}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => !isDisabled && handleSelectDay(day)}
                    className={cn(
                      "h-8 w-full rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed",
                      isSelected
                        ? "bg-blue-600 text-white font-semibold shadow-xs"
                        : isToday
                        ? "ring-1 ring-blue-500/50 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                        : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {/* Seletor de Hora e Minuto */}
            <div className="mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-500" />
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={String(parsedDate.getHours()).padStart(2, "0")}
                  onChange={(e) => handleTimeChange("hour", e.target.value)}
                  className="w-12 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-center font-mono text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-zinc-400">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={String(parsedDate.getMinutes()).padStart(2, "0")}
                  onChange={(e) => handleTimeChange("minute", e.target.value)}
                  className="w-12 h-8 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-center font-mono text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    const now = new Date();
                    setViewYear(now.getFullYear());
                    setViewMonth(now.getMonth());
                    commitDate(now);
                  }}
                  className="text-[11px] text-blue-600 dark:text-blue-400"
                >
                  Agora
                </Button>
                <Button
                  type="button"
                  size="xs"
                  onClick={() => setOpen(false)}
                  className="bg-blue-600 text-white hover:bg-blue-700 text-[11px]"
                >
                  OK
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SwitchControl({ checked, onChange, label, description, tone = "blue" }) {
  const activeBg =
    tone === "red"
      ? "bg-red-600"
      : tone === "emerald"
      ? "bg-emerald-600"
      : "bg-blue-600";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "w-full flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer",
        checked
          ? tone === "red"
            ? "border-red-500/40 bg-red-500/10"
            : tone === "emerald"
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-blue-500/40 bg-blue-500/10"
          : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40"
      )}
    >
      <div>
        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {label}
        </p>
        {description && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>

      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          checked ? activeBg : "bg-zinc-300 dark:bg-zinc-700"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-4" : "translate-x-0.5"
          )}
        />
      </span>
    </button>
  );
}

export default function AcessosTecnicosPage() {
  const { apiFetch } = useApiAuth();

  const [acessos, setAcessos] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Auxiliares carregados sob demanda
  const [sitesAux, setSitesAux] = useState([]);
  const [tecnicosAux, setTecnicosAux] = useState([]);
  const [loadingAux, setLoadingAux] = useState(false);

  // Sheet de Novo Acesso
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submittingAcesso, setSubmittingAcesso] = useState(false);

  // Campos do Acesso
  const [aprovado, setAprovado] = useState(true);
  const [erro, setErro] = useState(false);
  const [tipoCredencial, setTipoCredencial] = useState("CA");
  const [codigoCredencial, setCodigoCredencial] = useState("");
  const [dataEntrada, setDataEntrada] = useState(getNowDateTimeLocal);
  const [siteId, setSiteId] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [tipoServico, setTipoServico] = useState("Manutenção Corretiva");

  // Modal de Cadastro de Novo Técnico (aberto de dentro do combobox)
  const [tecnicoModalOpen, setTecnicoModalOpen] = useState(false);
  const [novoTecNome, setNovoTecNome] = useState("");
  const [novoTecDoc, setNovoTecDoc] = useState("");
  const [novoTecTel, setNovoTecTel] = useState("");
  const [submittingTec, setSubmittingTec] = useState(false);

  // Modal de Registrar Saída
  const [saidaModalAcesso, setSaidaModalAcesso] = useState(null);
  const [dataSaidaInput, setDataSaidaInput] = useState(getNowDateTimeLocal);
  const [submittingSaida, setSubmittingSaida] = useState(false);

  useEscapeToClose(tecnicoModalOpen, () => setTecnicoModalOpen(false), {
    enabled: !submittingTec,
  });
  useEscapeToClose(
    Boolean(saidaModalAcesso),
    () => setSaidaModalAcesso(null),
    { enabled: !submittingSaida }
  );

  const carregarAcessos = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingList(true);
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          toast.error("Erro ao carregar acessos", {
            description:
              data.error || "Não foi possível consultar os acessos ativos.",
          });
          return;
        }
        setAcessos(data.acessos || []);
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar os acessos.",
        });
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
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;
        if (!response.ok) {
          toast.error("Erro ao carregar acessos", {
            description:
              data.error || "Não foi possível consultar os acessos ativos.",
          });
          setLoadingList(false);
          return;
        }
        setAcessos(data.acessos || []);
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os acessos.",
          });
        }
      } finally {
        if (isMounted) setLoadingList(false);
      }
    }
    initialFetch();
    return () => {
      isMounted = false;
    };
  }, [apiFetch]);

  const carregarAuxiliares = useCallback(async () => {
    if (sitesAux.length > 0 && tecnicosAux.length > 0) return;
    setLoadingAux(true);
    try {
      const [sitesRes, tecRes] = await Promise.all([
        sitesAux.length === 0
          ? apiFetch(`${API_ENDPOINT}?scope=sites`, {
              method: "GET",
              cache: "no-store",
            })
          : null,
        tecnicosAux.length === 0
          ? apiFetch(`${API_ENDPOINT}?scope=tecnicos`, {
              method: "GET",
              cache: "no-store",
            })
          : null,
      ]);

      if (sitesRes && sitesRes.ok) {
        const d = await sitesRes.json();
        setSitesAux(d.sites || []);
      }
      if (tecRes && tecRes.ok) {
        const d = await tecRes.json();
        setTecnicosAux(d.tecnicos || []);
      }
    } catch {
      toast.error("Erro ao carregar dados auxiliares");
    } finally {
      setLoadingAux(false);
    }
  }, [apiFetch, sitesAux.length, tecnicosAux.length]);

  const handleOpenNovoAcesso = () => {
    setAprovado(true);
    setErro(false);
    setTipoCredencial("CA");
    setCodigoCredencial("");
    setDataEntrada(getNowDateTimeLocal());
    setSiteId("");
    setTecnicoId("");
    setEmpresa("");
    setTipoServico("Manutenção Corretiva");
    setSheetOpen(true);
    carregarAuxiliares();
  };

  const handleSubmitAcesso = async (e) => {
    e.preventDefault();
    if (!siteId) {
      toast.error("Site obrigatório", { description: "Selecione um site." });
      return;
    }
    if (!tecnicoId) {
      toast.error("Técnico obrigatório", {
        description: "Selecione um técnico.",
      });
      return;
    }
    if (tipoCredencial !== "Lista Vertis" && !codigoCredencial.trim()) {
      toast.error("Código obrigatório", {
        description: "Informe o código da credencial.",
      });
      return;
    }

    const entradaDate = new Date(dataEntrada);
    const agora = new Date();
    if (
      Number.isNaN(entradaDate.getTime()) ||
      entradaDate.getFullYear() !== agora.getFullYear() ||
      entradaDate.getMonth() !== agora.getMonth() ||
      entradaDate.getDate() !== agora.getDate()
    ) {
      toast.error("Data de entrada inválida", {
        description: "A data de entrada deve ser exatamente a data de hoje.",
      });
      return;
    }

    setSubmittingAcesso(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aprovado,
          erro,
          tipoCredencial,
          codigoCredencial:
            tipoCredencial === "Lista Vertis" ? "" : codigoCredencial.trim(),
          dataEntrada: new Date(dataEntrada).toISOString(),
          siteId,
          tecnicoId,
          empresa: empresa.trim(),
          tipoServico,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao registrar acesso", {
          description: data.error || "Não foi possível salvar o acesso.",
        });
        return;
      }

      toast.success("Acesso registrado com sucesso");
      setSheetOpen(false);
      await carregarAcessos({ silent: true });
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setSubmittingAcesso(false);
    }
  };

  const handleCriarTecnico = async (e) => {
    e.preventDefault();
    if (!novoTecNome.trim() || !novoTecDoc.trim() || !novoTecTel.trim()) {
      toast.error("Campos obrigatórios", {
        description: "Preencha nome, documento e telefone do técnico.",
      });
      return;
    }

    setSubmittingTec(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "criar_tecnico",
          nome: novoTecNome.trim(),
          documento: novoTecDoc.trim(),
          telefone: novoTecTel.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao cadastrar técnico", {
          description:
            data.error || "Não foi possível concluir o cadastro do técnico.",
        });
        return;
      }

      toast.success("Técnico cadastrado", {
        description: `${data.tecnico.nome} - ${formatDocumento(
          data.tecnico.documento
        )}`,
      });

      setTecnicosAux((prev) =>
        [...prev, data.tecnico].sort((a, b) =>
          a.nome.localeCompare(b.nome, "pt-BR")
        )
      );
      setTecnicoId(data.tecnico.id);
      setNovoTecNome("");
      setNovoTecDoc("");
      setNovoTecTel("");
      setTecnicoModalOpen(false);
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setSubmittingTec(false);
    }
  };

  const handleOpenSaidaModal = (acesso) => {
    setSaidaModalAcesso(acesso);
    setDataSaidaInput(getNowDateTimeLocal());
  };

  const handleConfirmarSaida = async (e) => {
    e.preventDefault();
    if (!saidaModalAcesso) return;

    const saidaMs = new Date(dataSaidaInput).getTime();
    const entradaMs = new Date(saidaModalAcesso.dataEntrada).getTime();
    if (
      !Number.isFinite(saidaMs) ||
      (Number.isFinite(entradaMs) && saidaMs <= entradaMs)
    ) {
      toast.error("Horário de saída inválido", {
        description:
          "A data e hora de saída devem ser posteriores à data de entrada.",
      });
      return;
    }

    setSubmittingSaida(true);
    try {
      const response = await apiFetch(API_ENDPOINT, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: saidaModalAcesso.id,
          dataSaida: new Date(dataSaidaInput).toISOString(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao registrar saída", {
          description: data.error || "Não foi possível registrar a saída.",
        });
        return;
      }

      toast.success("Saída registrada", {
        description: `${saidaModalAcesso.tecnicoNome} saiu de ${saidaModalAcesso.siteNome}.`,
      });
      setAcessos((prev) => prev.filter((a) => a.id !== saidaModalAcesso.id));
      setSaidaModalAcesso(null);
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setSubmittingSaida(false);
    }
  };

  const siteOptions = useMemo(
    () =>
      sitesAux.map((s) => ({
        value: s.id,
        label: s.nome,
        description: [s.msan, s.uf, s.endereco].filter(Boolean).join(" • "),
      })),
    [sitesAux]
  );

  const selectedSite = useMemo(
    () => sitesAux.find((s) => s.id === siteId) || null,
    [sitesAux, siteId]
  );

  const tecnicoOptions = useMemo(
    () =>
      tecnicosAux.map((t) => ({
        value: t.id,
        label: `${t.nome} - ${formatDocumento(t.documento)}`,
        description: `Tel: ${formatTelefone(t.telefone)}`,
      })),
    [tecnicosAux]
  );

  const acessosFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return acessos;
    return acessos.filter(
      (a) =>
        a.tecnicoNome?.toLowerCase().includes(termo) ||
        a.tecnicoDocumento?.toLowerCase().includes(termo) ||
        a.empresa?.toLowerCase().includes(termo) ||
        a.siteNome?.toLowerCase().includes(termo) ||
        a.siteMsan?.toLowerCase().includes(termo) ||
        a.tipoCredencial?.toLowerCase().includes(termo) ||
        a.codigoCredencial?.toLowerCase().includes(termo) ||
        a.tipoServico?.toLowerCase().includes(termo)
    );
  }, [acessos, searchQuery]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="telecom-tecnicos-acessos-header"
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
            <span>Técnicos</span>
            <span>&bull;</span>
            <span>Acessos</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <KeyRound className="h-5 w-5" />
            </span>
            Acessos de Técnicos
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Controle de entrada e saída de técnicos em sites, credenciais
            utilizadas e serviços em execução.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => carregarAcessos()}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="telecom-tecnicos-acessos-new"
            onClick={handleOpenNovoAcesso}
            className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Registrar Entrada
          </Button>
        </div>
      </motion.div>

      {/* Tabela de Técnicos em Site (sem dataSaida) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader
            data-tour="telecom-tecnicos-acessos-search"
            className="pb-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-96">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por técnico, documento, site, MSAN, credencial..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Em site agora:{" "}
                <strong className="text-blue-600 dark:text-blue-400">
                  {acessosFiltrados.length}
                </strong>{" "}
                técnico(s)
              </span>
            </div>
          </CardHeader>

          <CardContent
            data-tour="telecom-tecnicos-acessos-table"
            className="pt-0"
          >
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                <span className="text-xs">Carregando técnicos em site...</span>
              </div>
            ) : acessosFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <KeyRound className="h-8 w-8 text-blue-500/70 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum técnico em site no momento
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Registrar Entrada&rdquo; para lançar um novo
                  acesso.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Técnico</TableHead>
                      <TableHead>Site / MSAN</TableHead>
                      <TableHead>Credencial</TableHead>
                      <TableHead>Tipo de Serviço</TableHead>
                      <TableHead>Entrada</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {acessosFiltrados.map((ac) => (
                      <TableRow key={ac.id}>
                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <p className="font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5 text-blue-500" />
                              {ac.tecnicoNome}
                            </p>
                            <p className="font-mono text-zinc-500 dark:text-zinc-400">
                              {formatDocumento(ac.tecnicoDocumento)}
                            </p>
                            {ac.empresa && (
                              <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                {ac.empresa}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs space-y-0.5 max-w-[230px]">
                            <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                              {ac.siteNome}
                            </p>
                            <p className="font-mono text-blue-600 dark:text-blue-400">
                              {ac.siteMsan || "—"}
                            </p>
                            <p className="text-zinc-500 dark:text-zinc-400 truncate">
                              {ac.siteEndereco || "—"}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <span className="inline-flex items-center rounded border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 font-semibold text-blue-600 dark:text-blue-400">
                              {ac.tipoCredencial}
                            </span>
                            {ac.codigoCredencial && (
                              <p className="font-mono text-zinc-600 dark:text-zinc-400">
                                {ac.codigoCredencial}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell>
                          <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1">
                            <Wrench className="h-3 w-3 text-zinc-400" />
                            {ac.tipoServico}
                          </span>
                        </TableCell>

                        <TableCell>
                          <span className="text-xs text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-blue-500" />
                            {formatDataHora(ac.dataEntrada)}
                          </span>
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
                                ac.aprovado
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                              )}
                            >
                              {ac.aprovado ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  Aprovado
                                </>
                              ) : (
                                "Não aprovado"
                              )}
                            </span>

                            {ac.erro && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:text-red-400">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Erro na abertura
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenSaidaModal(ac)}
                            className="h-8 text-xs border-blue-500/30 text-blue-600 hover:bg-blue-500/10 dark:text-blue-400"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Registrar Saída
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Sheet de Registro de Entrada */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <form onSubmit={handleSubmitAcesso} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Registrar Acesso de Técnico
              </SheetTitle>
              <SheetDescription>
                Selecione o site, o técnico, a credencial e o tipo de serviço
                para registrar a entrada.
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-5 pr-1">
              {/* Site */}
              <div className="space-y-2">
                <Label>Site *</Label>
                <SearchableSelect
                  value={siteId}
                  onValueChange={setSiteId}
                  options={siteOptions}
                  loading={loadingAux}
                  placeholder="Selecione o site..."
                  searchPlaceholder="Buscar por nome, MSAN ou endereço..."
                  emptyMessage="Nenhum site encontrado."
                />
                {selectedSite && (
                  <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-blue-500" />
                        {selectedSite.nome}
                      </span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        {selectedSite.msan || "Sem MSAN"}
                      </span>
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-400">
                      {selectedSite.endereco || "Sem endereço"}
                    </p>
                  </div>
                )}
              </div>

              {/* Técnico com botão de cadastro dentro do combobox */}
              <div className="space-y-2">
                <Label>Técnico *</Label>
                <SearchableSelect
                  value={tecnicoId}
                  onValueChange={setTecnicoId}
                  options={tecnicoOptions}
                  loading={loadingAux}
                  placeholder="Selecione o técnico (nome - documento)..."
                  searchPlaceholder="Buscar por nome ou CPF/RG..."
                  emptyMessage="Nenhum técnico encontrado."
                  renderFooter={({ close }) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        close();
                        setTecnicoModalOpen(true);
                      }}
                      className="w-full justify-start gap-2 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 hover:text-blue-700 dark:text-blue-400"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Cadastrar novo técnico
                    </Button>
                  )}
                />
              </div>

              {/* Empresa do Técnico neste acesso */}
              <div className="space-y-1.5">
                <Label htmlFor="acesso-empresa">Empresa</Label>
                <Input
                  id="acesso-empresa"
                  value={empresa}
                  onChange={(e) => setEmpresa(e.target.value)}
                  placeholder="Nome da empresa..."
                />
              </div>

              {/* Credencial */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Tipo de Credencial *</Label>
                  <SearchableSelect
                    value={tipoCredencial}
                    onValueChange={(val) => {
                      setTipoCredencial(val);
                      if (val === "Lista Vertis") {
                        setCodigoCredencial("");
                      }
                    }}
                    options={TIPOS_CREDENCIAL}
                    placeholder="Selecione..."
                    searchPlaceholder="Buscar..."
                  />
                </div>

                {tipoCredencial !== "Lista Vertis" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="acesso-cod-credencial">
                      Código da Credencial *
                    </Label>
                    <Input
                      id="acesso-cod-credencial"
                      value={codigoCredencial}
                      onChange={(e) => setCodigoCredencial(e.target.value)}
                      placeholder="Digite o código..."
                      required
                    />
                  </div>
                )}
              </div>

              {/* Tipo de Serviço e Data de Entrada */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Tipo de Serviço *</Label>
                  <SearchableSelect
                    value={tipoServico}
                    onValueChange={setTipoServico}
                    options={TIPOS_SERVICO}
                    placeholder="Selecione o serviço..."
                    searchPlaceholder="Buscar serviço..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="acesso-data-entrada">
                    Data e Hora de Entrada *
                  </Label>
                  <DateTimePicker
                    id="acesso-data-entrada"
                    value={dataEntrada}
                    onChange={setDataEntrada}
                    onlyToday
                  />
                </div>
              </div>

              {/* Switches: Aprovado e Erro na abertura */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <SwitchControl
                  checked={aprovado}
                  onChange={setAprovado}
                  label="Acesso Aprovado"
                  description="Indica se o acesso foi aprovado"
                  tone="emerald"
                />
                <SwitchControl
                  checked={erro}
                  onChange={setErro}
                  label="Erro na Abertura"
                  description="Indica se houve falha na abertura"
                  tone="red"
                />
              </div>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
                disabled={submittingAcesso}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submittingAcesso}
                className="bg-blue-600 text-white hover:bg-blue-700"
              >
                {submittingAcesso && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Registrar Entrada
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Modal de Cadastro de Novo Técnico */}
      <AnimatePresence>
        {tecnicoModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setTecnicoModalOpen(false)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 overflow-hidden"
            >
              <form onSubmit={handleCriarTecnico}>
                <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <h2 className="text-base font-bold">
                      Cadastrar Novo Técnico
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTecnicoModalOpen(false)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="tec-nome">Nome Completo *</Label>
                    <Input
                      id="tec-nome"
                      value={novoTecNome}
                      onChange={(e) => setNovoTecNome(e.target.value)}
                      placeholder="Nome do técnico"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="tec-doc">Documento (CPF ou RG) *</Label>
                    <Input
                      id="tec-doc"
                      value={novoTecDoc}
                      onChange={(e) => setNovoTecDoc(e.target.value)}
                      placeholder="Ex: 123.456.789-00"
                      required
                    />
                    {novoTecDoc.trim() && (
                      <p className="text-[11px] text-zinc-500">
                        Exibição: <strong>{formatDocumento(novoTecDoc)}</strong>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="tec-tel">Telefone *</Label>
                    <Input
                      id="tec-tel"
                      value={novoTecTel}
                      onChange={(e) =>
                        setNovoTecTel(formatTelefoneInput(e.target.value))
                      }
                      placeholder="(11) 99999-9999"
                      required
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTecnicoModalOpen(false)}
                    disabled={submittingTec}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingTec}
                    className="bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {submittingTec && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Cadastrar Técnico
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal de Registrar Saída */}
      <AnimatePresence>
        {saidaModalAcesso && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSaidaModalAcesso(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              <form onSubmit={handleConfirmarSaida}>
                <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <LogOut className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <h2 className="text-base font-bold">
                      Registrar Saída do Site
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSaidaModalAcesso(null)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-xs space-y-1 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {saidaModalAcesso.tecnicoNome} (
                      {formatDocumento(saidaModalAcesso.tecnicoDocumento)})
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Site: <strong>{saidaModalAcesso.siteNome}</strong>
                    </p>
                    <p className="text-zinc-500 dark:text-zinc-400">
                      Entrada:{" "}
                      <strong>
                        {formatDataHora(saidaModalAcesso.dataEntrada)}
                      </strong>
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="acesso-data-saida">
                      Data e Hora da Saída *
                    </Label>
                    <DateTimePicker
                      id="acesso-data-saida"
                      value={dataSaidaInput}
                      onChange={setDataSaidaInput}
                      minDate={saidaModalAcesso.dataEntrada}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSaidaModalAcesso(null)}
                    disabled={submittingSaida}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={submittingSaida}
                    className="bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {submittingSaida && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Confirmar Saída
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
