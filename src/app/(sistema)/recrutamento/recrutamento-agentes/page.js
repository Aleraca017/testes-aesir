"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ClipboardCheck,
  UserPlus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  User,
  Building2,
  Phone,
  FileBadge,
  Tag,
  Flame,
  Activity,
  FileText,
  History,
  MessageSquarePlus,
  Copy,
  Check,
  CheckCircle2,
  ArrowUpRight,
  ChevronRight,
  AlertCircle,
  MapPin,
  Siren,
  X,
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
import { UfCidadeSelect } from "@/components/ui/uf-cidade-select";
import { RecrutamentoStepper } from "@/components/recrutamento/recrutamento-stepper";
import { SolicitacoesApoioTab } from "@/components/recrutamento/solicitacoes-apoio-tab";
import {
  CATEGORIAS_RECRUTAMENTO,
  CATEGORIAS_RECRUTAMENTO_MAP,
  CRITICIDADES_RECRUTAMENTO,
  CRITICIDADES_MAP,
  TIPOS_RECRUTAMENTO,
  TIPOS_MAP,
  TODOS_STATUS_RECRUTAMENTO,
  STATUS_RECRUTAMENTO_MAP,
  getStatusRecrutamentoBadgeClass,
} from "@/constants/recrutamento";
import {
  onlyDigits,
  validateNomeCompleto,
  validateCpf,
  validateCnpj,
  validateTelefoneBr,
  formatCpfInput,
  formatCpfDisplay,
  formatCnpjInput,
  formatCnpjDisplay,
  formatTelefoneInput,
  formatTelefoneDisplay,
} from "@/lib/validators-br";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const STATUS_FILTERS = [
  { id: "todos", label: "Todos" },
  ...TODOS_STATUS_RECRUTAMENTO.map((s) => ({ id: s.id, label: s.label })),
];

const EMPTY_CEP_LOCKS = {
  uf: false,
  cidade: false,
};

function formatCepInput(value) {
  const digits = onlyDigits(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

const HISTORICO_TIPO_LABELS = {
  criacao: {
    label: "Criação",
    badgeClass:
      "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  },
  status: {
    label: "Etapa",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  edicao: {
    label: "Edição",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  tratativa: {
    label: "Tratativa",
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
  },
  efetivacao: {
    label: "Efetivação",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
};

function formatDataHora(isoString) {
  if (!isoString) return "—";
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("pt-BR", {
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

function getInitials(nome) {
  if (!nome || typeof nome !== "string") return "RA";
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "RA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function RecrutamentoDeAgentesPage() {
  const { apiFetch } = useApiAuth();

  const [demandas, setDemandas] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState("pre_cadastros");
  const [apoioTabOpened, setApoioTabOpened] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [criticidadeFilter, setCriticidadeFilter] = useState("todas");

  // Permissões explícitas
  const podeCadastrar = Boolean(
    minhasPermissoes?.cadastrar_recrutamento_agentes
  );
  const podeEditar = Boolean(minhasPermissoes?.editar_recrutamento_agentes);
  const podeCadastrarAgentesCampo = Boolean(
    minhasPermissoes?.cadastrar_agentes_campo
  );

  // Sheet do Framer Motion: "create" | "view" | "edit"
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("view");
  const [selectedDemanda, setSelectedDemanda] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [razaoSocial, setRazaoSocial] = useState("");
  const [cpfInput, setCpfInput] = useState("");
  const [cnpjInput, setCnpjInput] = useState("");
  const [telefoneInput, setTelefoneInput] = useState("");
  const [categorias, setCategorias] = useState([]);
  const [cep, setCep] = useState("");
  const [cepInfo, setCepInfo] = useState("");
  const [cepAutoFilled, setCepAutoFilled] = useState(EMPTY_CEP_LOCKS);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [localizacao, setLocalizacao] = useState(null);
  const [uf, setUf] = useState("");
  const [cidade, setCidade] = useState("");
  const [criticidade, setCriticidade] = useState("media");
  const [tipo, setTipo] = useState("ativo");
  const [status, setStatus] = useState("verificacao");
  const [observacoes, setObservacoes] = useState("");

  const cepRequestRef = useRef(0);

  // Ações assíncronas da Sheet
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [tratativaTexto, setTratativaTexto] = useState("");
  const [addingTratativa, setAddingTratativa] = useState(false);
  const [efetivando, setEfetivando] = useState(false);

  const resetForm = useCallback((demanda = null) => {
    setTratativaTexto("");
    cepRequestRef.current += 1;
    setBuscandoCep(false);
    setCepInfo("");
    setCepAutoFilled(EMPTY_CEP_LOCKS);

    if (!demanda) {
      setNome("");
      setRazaoSocial("");
      setCpfInput("");
      setCnpjInput("");
      setTelefoneInput("");
      setCategorias([]);
      setCep("");
      setLocalizacao(null);
      setUf("");
      setCidade("");
      setCriticidade("media");
      setTipo("ativo");
      setStatus("verificacao");
      setObservacoes("");
      return;
    }

    setNome(demanda.nome || "");
    setRazaoSocial(demanda.razaoSocial || "");
    setCpfInput(
      demanda.cpf ? formatCpfInput(String(demanda.cpf).padStart(11, "0")) : ""
    );
    setCnpjInput(
      demanda.cnpj ? formatCnpjInput(String(demanda.cnpj).padStart(14, "0")) : ""
    );
    setTelefoneInput(
      demanda.telefone ? formatTelefoneInput(demanda.telefone) : ""
    );
    setCategorias(Array.isArray(demanda.categorias) ? [...demanda.categorias] : []);
    setCep(demanda.cep ? formatCepInput(demanda.cep) : "");
    setLocalizacao(
      demanda.localizacao &&
        typeof demanda.localizacao.latitude === "number" &&
        typeof demanda.localizacao.longitude === "number"
        ? {
            latitude: demanda.localizacao.latitude,
            longitude: demanda.localizacao.longitude,
          }
        : null
    );
    setUf(demanda.uf || "");
    setCidade(demanda.cidade || "");
    setCriticidade(demanda.criticidade || "media");
    setTipo(demanda.tipo || "ativo");
    setStatus(demanda.status || "verificacao");
    setObservacoes(demanda.observacoes || "");
  }, []);

  const fetchDemandas = useCallback(async () => {
    const response = await apiFetch("/api/recrutamento/recrutamento-agentes", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(
        data?.error || "Não foi possível carregar o recrutamento de agentes."
      );
    }
    return data;
  }, [apiFetch]);

  useEffect(() => {
    let cancelado = false;

    fetchDemandas()
      .then((data) => {
        if (cancelado) return;
        setDemandas(Array.isArray(data.demandas) ? data.demandas : []);
        if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
          setMinhasPermissoes(data.minhasPermissoes);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error("Erro ao carregar demandas", {
            description:
              err?.message || "Falha ao consultar pré-cadastros de agentes.",
          });
        }
      })
      .finally(() => {
        if (!cancelado) setLoadingList(false);
      });

    return () => {
      cancelado = true;
    };
  }, [fetchDemandas]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchDemandas();
      setDemandas(Array.isArray(data.demandas) ? data.demandas : []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch (err) {
      toast.error("Erro ao atualizar", {
        description: err?.message || "Falha de comunicação com o servidor.",
      });
    } finally {
      setRefreshing(false);
    }
  }, [fetchDemandas]);

  const contadoresStatus = useMemo(() => {
    const counts = {
      todos: demandas.length,
      verificacao: 0,
      apto: 0,
      contato: 0,
      prospectado: 0,
      nao_prospectado: 0,
    };

    for (const d of demandas) {
      if (counts[d.status] !== undefined) {
        counts[d.status] += 1;
      }
    }
    return counts;
  }, [demandas]);

  const demandasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    const termoDigits = onlyDigits(termo);

    return demandas.filter((d) => {
      if (statusFilter !== "todos" && d.status !== statusFilter) return false;
      if (
        criticidadeFilter !== "todas" &&
        d.criticidade !== criticidadeFilter
      ) {
        return false;
      }
      if (!termo) return true;

      const cpfStr = d.cpf ? String(d.cpf).padStart(11, "0") : "";
      const cnpjStr = d.cnpj ? String(d.cnpj).padStart(14, "0") : "";
      const telStr = d.telefone ? String(d.telefone) : "";

      const catsMatch = (d.categorias || []).some((catId) =>
        (CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label || catId)
          .toLowerCase()
          .includes(termo)
      );

      return (
        d.nome?.toLowerCase().includes(termo) ||
        d.razaoSocial?.toLowerCase().includes(termo) ||
        d.cidade?.toLowerCase().includes(termo) ||
        d.uf?.toLowerCase().includes(termo) ||
        d.observacoes?.toLowerCase().includes(termo) ||
        catsMatch ||
        (termoDigits &&
          (cpfStr.includes(termoDigits) ||
            cnpjStr.includes(termoDigits) ||
            telStr.includes(termoDigits)))
      );
    });
  }, [demandas, searchQuery, statusFilter, criticidadeFilter]);

  // Validações em tempo real no formulário
  const nomeCheck = useMemo(() => validateNomeCompleto(nome), [nome]);
  const cpfDigits = onlyDigits(cpfInput);
  const cnpjDigits = onlyDigits(cnpjInput);
  const telDigits = onlyDigits(telefoneInput);

  const cpfCheck = useMemo(
    () => (cpfDigits ? validateCpf(cpfDigits) : { ok: true, value: null }),
    [cpfDigits]
  );
  const cnpjCheck = useMemo(
    () => (cnpjDigits ? validateCnpj(cnpjDigits) : { ok: true, value: null }),
    [cnpjDigits]
  );
  const telefoneCheck = useMemo(
    () =>
      telDigits
        ? validateTelefoneBr(telDigits)
        : { ok: false, value: null, error: "" },
    [telDigits]
  );

  const handleCriarPreCadastroFromApoio = (sol) => {
    if (!podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_recrutamento_agentes' habilitada.",
      });
      return;
    }

    setSelectedDemanda(null);
    resetForm(null);
    setUf(sol.uf || "");
    setCidade(sol.cidade || "");
    setLocalizacao(
      sol.localizacao &&
        typeof sol.localizacao.latitude === "number" &&
        typeof sol.localizacao.longitude === "number"
        ? {
            latitude: sol.localizacao.latitude,
            longitude: sol.localizacao.longitude,
          }
        : null
    );
    setCategorias(Array.isArray(sol.categorias) ? [...sol.categorias] : []);
    setCriticidade(sol.criticidade || "media");
    setTipo(sol.substatus === "recrutamento_passivo" ? "passivo" : "ativo");
    setObservacoes(
      [
        sol.protocolo ? `Solicitação SGR: ${sol.protocolo}` : null,
        sol.enderecoReferencia || null,
        sol.observacoes || null,
      ]
        .filter(Boolean)
        .join(" | ")
    );
    setActiveTab("pre_cadastros");
    setSheetMode("create");
    setSheetOpen(true);
  };

  const handleOpenCreateSheet = () => {
    if (!podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_recrutamento_agentes' habilitada.",
      });
      return;
    }
    setSelectedDemanda(null);
    resetForm(null);
    setSheetMode("create");
    setSheetOpen(true);
  };

  const handleOpenViewSheet = (demanda) => {
    setSelectedDemanda(demanda);
    resetForm(demanda);
    setSheetMode("view");
    setSheetOpen(true);
  };

  const handleEnterEditMode = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_recrutamento_agentes' habilitada.",
      });
      return;
    }
    if (!selectedDemanda) return;
    resetForm(selectedDemanda);
    setSheetMode("edit");
  };

  const handleToggleCategoria = (catId) => {
    setCategorias((prev) =>
      prev.includes(catId)
        ? prev.filter((item) => item !== catId)
        : [...prev, catId]
    );
  };

  const syncDemandaInState = useCallback((updated) => {
    if (!updated) return;
    setDemandas((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      const next = exists
        ? prev.map((d) => (d.id === updated.id ? updated : d))
        : [updated, ...prev];
      return next.sort((a, b) => {
        const tA = new Date(a.atualizadoEm || a.criadoEm || 0).getTime();
        const tB = new Date(b.atualizadoEm || b.criadoEm || 0).getTime();
        return tB - tA;
      });
    });
    setSelectedDemanda(updated);
  }, []);

  const handleBuscarCep = async (rawCep = cep) => {
    const digits = onlyDigits(rawCep).slice(0, 8);
    if (digits.length !== 8) {
      toast.error("CEP inválido", {
        description: "Informe um CEP com 8 dígitos numéricos.",
      });
      return;
    }

    const requestId = ++cepRequestRef.current;
    setBuscandoCep(true);
    setCepInfo("");
    setCepAutoFilled(EMPTY_CEP_LOCKS);

    try {
      const response = await apiFetch(`/api/localizacao/cep/${digits}`);
      const data = await response.json();

      if (requestId !== cepRequestRef.current) return;

      if (!response.ok) {
        setLocalizacao(null);
        setCepAutoFilled(EMPTY_CEP_LOCKS);
        toast.error("CEP não encontrado", {
          description:
            data.error ||
            "Não foi possível consultar o CEP informado. Selecione UF e cidade manualmente.",
        });
        return;
      }

      const resolvedUf = String(data.state || "").trim().toUpperCase();
      const resolvedCidade = String(data.city || "").trim();

      if (resolvedUf) {
        setUf(resolvedUf);
      }
      if (resolvedCidade) {
        setCidade(resolvedCidade);
      }

      const rawLat = data.location?.coordinates?.latitude;
      const rawLng = data.location?.coordinates?.longitude;
      const lat =
        rawLat !== undefined && rawLat !== null && rawLat !== ""
          ? Number(rawLat)
          : NaN;
      const lng =
        rawLng !== undefined && rawLng !== null && rawLng !== ""
          ? Number(rawLng)
          : NaN;
      const hasCoords =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;

      if (hasCoords) {
        setLocalizacao({ latitude: lat, longitude: lng });
      } else {
        setLocalizacao(null);
      }

      setCepAutoFilled({
        uf: Boolean(resolvedUf),
        cidade: Boolean(resolvedCidade),
      });

      const localTexto = [resolvedCidade, resolvedUf]
        .filter(Boolean)
        .join("/");
      const resumo = [data.street, data.neighborhood, localTexto]
        .filter(Boolean)
        .join(" — ");
      setCepInfo(resumo || `CEP ${formatCepInput(digits)} localizado`);

      toast.success("CEP localizado!", {
        description: hasCoords
          ? "UF, cidade e localização vinculados automaticamente."
          : "UF e cidade preenchidos. Este CEP não retornou coordenadas na base.",
      });
    } catch (err) {
      if (requestId !== cepRequestRef.current) return;
      toast.error("Erro ao consultar CEP", {
        description:
          err.message || "Falha de comunicação com o serviço de CEP.",
      });
    } finally {
      if (requestId === cepRequestRef.current) {
        setBuscandoCep(false);
      }
    }
  };

  const handleCepChange = (rawValue) => {
    const formatted = formatCepInput(rawValue);
    const digits = onlyDigits(formatted);
    setCep(formatted);

    if (digits.length === 8) {
      handleBuscarCep(digits);
    } else {
      cepRequestRef.current += 1;
      setBuscandoCep(false);
      setCepInfo("");
      setCepAutoFilled(EMPTY_CEP_LOCKS);
      setLocalizacao(null);
    }
  };

  const handleLimparCep = () => {
    cepRequestRef.current += 1;
    setBuscandoCep(false);
    setCep("");
    setCepInfo("");
    setCepAutoFilled(EMPTY_CEP_LOCKS);
    setLocalizacao(null);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();

    if (buscandoCep) {
      toast.warning("Aguarde a busca de CEP finalizar antes de salvar.");
      return;
    }

    if (sheetMode === "create" && !podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_recrutamento_agentes' habilitada.",
      });
      return;
    }

    if (sheetMode === "edit" && !podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_recrutamento_agentes' habilitada.",
      });
      return;
    }

    if (!nomeCheck.ok) {
      toast.error("Nome inválido", { description: nomeCheck.error });
      return;
    }

    if (cpfDigits && !cpfCheck.ok) {
      toast.error("CPF inválido", { description: cpfCheck.error });
      return;
    }

    if (cnpjDigits && !cnpjCheck.ok) {
      toast.error("CNPJ inválido", { description: cnpjCheck.error });
      return;
    }

    if (!cpfDigits && !cnpjDigits) {
      toast.error("Documento obrigatório", {
        description: "Informe obrigatoriamente um CPF ou um CNPJ válido.",
      });
      return;
    }

    const telValidation = validateTelefoneBr(telefoneInput);
    if (!telValidation.ok) {
      toast.error("Telefone inválido", { description: telValidation.error });
      return;
    }

    if (categorias.length === 0) {
      toast.error("Categoria obrigatória", {
        description: "Selecione pelo menos uma categoria.",
      });
      return;
    }

    const cepDigits = onlyDigits(cep);
    if (cepDigits.length > 0 && cepDigits.length !== 8) {
      toast.error("CEP inválido", {
        description: "Informe os 8 dígitos do CEP ou deixe o campo em branco.",
      });
      return;
    }

    if (!uf || !cidade) {
      toast.error("Localidade obrigatória", {
        description: "Selecione a UF e a cidade da demanda.",
      });
      return;
    }

    const payload = {
      nome: nomeCheck.value,
      razaoSocial: razaoSocial.trim(),
      cpf: cpfDigits || null,
      cnpj: cnpjDigits || null,
      telefone: telValidation.value,
      categorias,
      cep: cepDigits,
      localizacao: cepDigits.length === 8 ? localizacao : null,
      uf,
      cidade,
      criticidade,
      tipo,
      status,
      observacoes: observacoes.trim(),
    };

    setSubmitting(true);
    try {
      if (sheetMode === "create") {
        const response = await apiFetch(
          "/api/recrutamento/recrutamento-agentes",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data?.title || "Erro ao cadastrar",
            { description: data?.error || "Verifique os dados informados." }
          );
          return;
        }

        syncDemandaInState(data.demanda);
        toast.success("Pré-cadastro criado", {
          description: `${data.demanda.nome} adicionado ao pipeline de recrutamento.`,
        });
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedDemanda) {
        const response = await apiFetch(
          "/api/recrutamento/recrutamento-agentes",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: selectedDemanda.id,
              action: "editar",
              ...payload,
            }),
          }
        );
        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data?.title || "Erro ao atualizar",
            {
              description:
                data?.error || "Não foi possível salvar as alterações.",
            }
          );
          return;
        }

        syncDemandaInState(data.demanda);
        resetForm(data.demanda);
        setSheetMode("view");
        toast.success("Cadastro atualizado", {
          description: `Alterações de ${data.demanda.nome} salvas no histórico.`,
        });
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAlterarStatusView = async (novoStatus) => {
    if (!selectedDemanda) return;
    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_recrutamento_agentes' habilitada.",
      });
      return;
    }
    if (selectedDemanda.status === novoStatus) return;

    setUpdatingStatusId(novoStatus);
    try {
      const response = await apiFetch(
        "/api/recrutamento/recrutamento-agentes",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedDemanda.id,
            action: "alterar_status",
            status: novoStatus,
          }),
        }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao alterar etapa", {
          description: data?.error || "Não foi possível atualizar o status.",
        });
        return;
      }

      syncDemandaInState(data.demanda);
      setStatus(data.demanda.status);
      const meta = STATUS_RECRUTAMENTO_MAP[novoStatus];
      toast.success("Etapa atualizada", {
        description: `${data.demanda.nome} movido para ${meta?.label || novoStatus}.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível atualizar a etapa no servidor.",
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleAdicionarTratativa = async (e) => {
    e.preventDefault();
    if (!selectedDemanda) return;

    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_recrutamento_agentes' habilitada.",
      });
      return;
    }

    const texto = tratativaTexto.trim();
    if (!texto) {
      toast.warning("Informe a tratativa", {
        description: "Digite o registro antes de salvar no histórico.",
      });
      return;
    }

    setAddingTratativa(true);
    try {
      const response = await apiFetch(
        "/api/recrutamento/recrutamento-agentes",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedDemanda.id,
            action: "adicionar_tratativa",
            descricao: texto,
          }),
        }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao registrar tratativa", {
          description: data?.error || "Tente novamente em instantes.",
        });
        return;
      }

      syncDemandaInState(data.demanda);
      setTratativaTexto("");
      toast.success("Tratativa registrada no histórico");
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível salvar a tratativa.",
      });
    } finally {
      setAddingTratativa(false);
    }
  };

  const handleEfetivarAgente = async () => {
    if (!selectedDemanda) return;

    if (!podeEditar || !podeCadastrarAgentesCampo) {
      toast.error("Permissão necessária", {
        description:
          "É necessário possuir 'editar_recrutamento_agentes' e 'cadastrar_agentes_campo'.",
      });
      return;
    }

    setEfetivando(true);
    try {
      const response = await apiFetch(
        "/api/recrutamento/recrutamento-agentes",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedDemanda.id,
            action: "efetivar",
          }),
        }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Não foi possível efetivar", {
          description: data?.error || "Verifique as permissões e o status.",
        });
        return;
      }

      syncDemandaInState(data.demanda);
      toast.success("Agente efetivado!", {
        description: `${data.demanda.nome} foi cadastrado em Recrutamento > Agentes.`,
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Não foi possível concluir a efetivação.",
      });
    } finally {
      setEfetivando(false);
    }
  };

  const handleCopyText = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copiado`, { description: String(value) });
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="recrutamento-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Recrutamento</span>
            <span>&bull;</span>
            <span>Recrutamento de Agentes</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <ClipboardCheck className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Recrutamento de Agentes
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Organize demandas e pré-cadastros de prospecção, acompanhe o funil de verificação até a decisão final e mantenha o histórico de tratativas.
          </p>
        </div>

        {activeTab === "pre_cadastros" && (
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              disabled={loadingList || refreshing}
            >
              <RefreshCw
                className={cn(
                  "h-4 w-4",
                  (loadingList || refreshing) && "animate-spin"
                )}
              />
              Atualizar
            </Button>

            <Button
              type="button"
              data-tour="recrutamento-novo"
              disabled={!podeCadastrar}
              onClick={handleOpenCreateSheet}
              title={
                !podeCadastrar
                  ? "Sem permissão para criar pré-cadastros (cadastrar_recrutamento_agentes = true)"
                  : "Novo pré-cadastro de agente"
              }
              className={cn(
                !podeCadastrar &&
                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              <UserPlus className="h-4 w-4" />
              Novo Pré-Cadastro
            </Button>
          </div>
        )}
      </motion.div>

      {/* Navegação de Abas */}
      <div
        data-tour="recrutamento-abas"
        className="flex border-b border-zinc-200 dark:border-zinc-800 gap-6"
      >
        <button
          type="button"
          onClick={() => setActiveTab("pre_cadastros")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "pre_cadastros"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <ClipboardCheck className="h-4 w-4" />
          Pré-Cadastros
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {demandas.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("apoio");
            if (!apoioTabOpened) setApoioTabOpened(true);
          }}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "apoio"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <Siren className="h-4 w-4" />
          Solicitações de Apoio (SGR)
        </button>
      </div>

      {/* Aba de Solicitações de Apoio (carregada sob demanda) */}
      {apoioTabOpened && (
        <div
          data-tour="recrutamento-apoio"
          className={activeTab === "apoio" ? "block" : "hidden"}
        >
          <SolicitacoesApoioTab
            podeEditar={podeEditar}
            podeCadastrarPreCadastro={podeCadastrar}
            onCriarPreCadastroFromApoio={handleCriarPreCadastroFromApoio}
          />
        </div>
      )}

      {/* Card Principal (Pré-Cadastros) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className={activeTab === "pre_cadastros" ? "block" : "hidden"}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader
            data-tour="recrutamento-filtros"
            className="pb-4 space-y-4"
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:w-96">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome, razão social, CPF/CNPJ, telefone, cidade ou categoria..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              {/* Filtro por Criticidade */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mr-1">
                  Criticidade:
                </span>
                {[
                  { id: "todas", label: "Todas" },
                  ...CRITICIDADES_RECRUTAMENTO.map((c) => ({
                    id: c.id,
                    label: c.label,
                  })),
                ].map((crit) => {
                  const active = criticidadeFilter === crit.id;
                  return (
                    <button
                      key={crit.id}
                      type="button"
                      onClick={() => setCriticidadeFilter(crit.id)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:bg-zinc-900"
                      )}
                    >
                      {crit.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filtro por Etapa do Stepper */}
            <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
              {STATUS_FILTERS.map((tab) => {
                const active = statusFilter === tab.id;
                const count = contadoresStatus[tab.id] ?? 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                        active
                          ? "bg-white/20 text-white dark:bg-black/15 dark:text-zinc-950"
                          : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <CardContent
            data-tour="recrutamento-lista"
            className="pt-0"
          >
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">
                  Carregando demandas de recrutamento...
                </span>
              </div>
            ) : demandasFiltradas.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ClipboardCheck className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  {demandas.length === 0
                    ? "Nenhuma demanda de recrutamento registrada"
                    : "Nenhuma demanda encontrada para os filtros aplicados"}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {demandas.length === 0
                    ? 'Clique em "Novo Pré-Cadastro" para iniciar o funil de recrutamento.'
                    : "Tente ajustar o termo de busca, criticidade ou etapa selecionada."}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Candidato / Razão Social</TableHead>
                      <TableHead>Documentos</TableHead>
                      <TableHead>Telefone</TableHead>
                      <TableHead>Categorias</TableHead>
                      <TableHead>Localidade</TableHead>
                      <TableHead>Criticidade / Tipo</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead className="w-10 text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {demandasFiltradas.map((d) => {
                      const statusMeta = STATUS_RECRUTAMENTO_MAP[d.status];
                      const critMeta = CRITICIDADES_MAP[d.criticidade];
                      const tipoMeta = TIPOS_MAP[d.tipo];

                      return (
                        <TableRow
                          key={d.id}
                          onClick={() => handleOpenViewSheet(d)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenViewSheet(d);
                            }
                          }}
                          tabIndex={0}
                          role="button"
                          aria-label={`Abrir pré-cadastro de ${d.nome}`}
                          className="group cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 dark:focus-visible:bg-zinc-900/70"
                        >
                          <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                {getInitials(d.nome)}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                                  {d.nome}
                                </p>
                                {d.razaoSocial && (
                                  <p className="truncate max-w-xs text-[11px] text-zinc-500 dark:text-zinc-400">
                                    {d.razaoSocial}
                                  </p>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                            <div className="space-y-0.5">
                              {d.cpf && <p>CPF: {formatCpfDisplay(d.cpf)}</p>}
                              {d.cnpj && (
                                <p>CNPJ: {formatCnpjDisplay(d.cnpj)}</p>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                            {formatTelefoneDisplay(d.telefone)}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-wrap gap-1 max-w-44">
                              {(d.categorias || []).map((catId) => (
                                <span
                                  key={catId}
                                  className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                >
                                  {CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label ||
                                    catId}
                                </span>
                              ))}
                            </div>
                          </TableCell>

                          <TableCell className="text-xs text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                            {[d.cidade, d.uf].filter(Boolean).join(" / ") ||
                              "—"}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                                  critMeta?.badgeClass
                                )}
                              >
                                {critMeta?.label || d.criticidade}
                              </span>
                              <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                                {tipoMeta?.label || d.tipo}
                              </span>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-1">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                                  getStatusRecrutamentoBadgeClass(d.status)
                                )}
                              >
                                {statusMeta?.label || d.status}
                              </span>
                              <div className="flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400">
                                <span>
                                  {d.historico?.length || 0} registro(s)
                                </span>
                                {d.efetivadoAgenteId && (
                                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    • Efetivado
                                  </span>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <ChevronRight className="ml-auto h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-700 dark:group-hover:text-zinc-200" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Sheet do Framer Motion */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {sheetMode === "create"
                    ? "Novo Pré-Cadastro"
                    : sheetMode === "edit"
                    ? "Edição de Pré-Cadastro"
                    : "Demanda de Recrutamento"}
                </span>

                {sheetMode !== "create" && selectedDemanda && (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                      getStatusRecrutamentoBadgeClass(selectedDemanda.status)
                    )}
                  >
                    {STATUS_RECRUTAMENTO_MAP[selectedDemanda.status]?.label ||
                      selectedDemanda.status}
                  </span>
                )}
              </div>

              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Pré-Cadastro de Agente"
                  : sheetMode === "edit"
                  ? `Editar: ${selectedDemanda?.nome}`
                  : selectedDemanda?.nome || "Pré-Cadastro"}
              </SheetTitle>

              <SheetDescription>
                {sheetMode === "create"
                  ? "Registre uma nova demanda ou candidato antes da efetivação como agente de campo."
                  : sheetMode === "edit"
                  ? "Atualize os dados cadastrais, categorias, localidade ou etapa do recrutamento."
                  : "Acompanhe e atualize a etapa no stepper, registre tratativas no histórico e efetive quando prospectado."}
              </SheetDescription>
            </SheetHeader>

            {/* MODO VISUALIZAÇÃO */}
            {sheetMode === "view" && selectedDemanda && (
              <div className="space-y-6 pt-2">
                {/* Stepper Interativo */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Fluxo de Recrutamento (Stepper)
                    </Label>
                    {!podeEditar && (
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Somente leitura (editar_recrutamento_agentes)
                      </span>
                    )}
                  </div>

                  <RecrutamentoStepper
                    value={selectedDemanda.status}
                    onChange={podeEditar ? handleAlterarStatusView : undefined}
                    disabled={!podeEditar}
                    loadingStatus={updatingStatusId}
                  />
                </div>

                {/* Ação de Efetivação quando status === "prospectado" */}
                {selectedDemanda.status === "prospectado" && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    {selectedDemanda.efetivadoAgenteId ? (
                      <>
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4" />
                            Agente efetivado em Agentes de Campo
                          </p>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                            Registro oficial criado em{" "}
                            {formatDataHora(selectedDemanda.efetivadoEm)} (ID:{" "}
                            <span className="font-mono">
                              {selectedDemanda.efetivadoAgenteId}
                            </span>
                            ).
                          </p>
                        </div>
                        <Button variant="outline" size="sm" asChild>
                          <Link href="/recrutamento/agentes">
                            Ver em Agentes
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="space-y-0.5">
                          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                            Candidato Prospectado (Recrutado)
                          </p>
                          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                            Você pode efetivar este pré-cadastro na base oficial de Agentes de Campo.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            efetivando ||
                            !podeEditar ||
                            !podeCadastrarAgentesCampo
                          }
                          onClick={handleEfetivarAgente}
                          title={
                            !podeEditar || !podeCadastrarAgentesCampo
                              ? "Requer permissões 'editar_recrutamento_agentes' e 'cadastrar_agentes_campo'"
                              : "Efetivar este candidato em Recrutamento > Agentes"
                          }
                          className={cn(
                            (!podeEditar || !podeCadastrarAgentesCampo) &&
                              "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                          )}
                        >
                          {efetivando ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Efetivando...
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" />
                              Efetivar em Agentes de Campo
                            </>
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {/* Dados Cadastrais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Building2 className="h-3.5 w-3.5" />
                      Razão Social
                    </div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {selectedDemanda.razaoSocial || "Não informada"}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Phone className="h-3.5 w-3.5" />
                        Telefone
                      </span>
                      {selectedDemanda.telefone ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText("Telefone", selectedDemanda.telefone)
                          }
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {formatTelefoneDisplay(selectedDemanda.telefone)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <FileBadge className="h-3.5 w-3.5" />
                      CPF
                    </div>
                    <p className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {formatCpfDisplay(selectedDemanda.cpf)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <FileBadge className="h-3.5 w-3.5" />
                      CNPJ
                    </div>
                    <p className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {formatCnpjDisplay(selectedDemanda.cnpj)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Tag className="h-3.5 w-3.5" />
                      Categorias
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedDemanda.categorias || []).map((catId) => (
                        <span
                          key={catId}
                          className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2.5 py-0.5 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                        >
                          {CATEGORIAS_RECRUTAMENTO_MAP[catId]?.label || catId}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Building2 className="h-3.5 w-3.5" />
                      Localidade / Prioridade
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {[selectedDemanda.cidade, selectedDemanda.uf]
                          .filter(Boolean)
                          .join(" / ") || "—"}
                      </p>
                      {(selectedDemanda.cep || selectedDemanda.localizacao) && (
                        <div className="flex flex-wrap items-center gap-2">
                          {selectedDemanda.cep && (
                            <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                              CEP: {formatCepInput(selectedDemanda.cep)}
                            </span>
                          )}
                          {selectedDemanda.localizacao && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              <MapPin className="h-3 w-3" />
                              GeoPoint vinculado
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                          CRITICIDADES_MAP[selectedDemanda.criticidade]
                            ?.badgeClass
                        )}
                      >
                        Criticidade:{" "}
                        {CRITICIDADES_MAP[selectedDemanda.criticidade]?.label ||
                          selectedDemanda.criticidade}
                      </span>
                      <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                        Tipo:{" "}
                        {TIPOS_MAP[selectedDemanda.tipo]?.label ||
                          selectedDemanda.tipo}
                      </span>
                    </div>
                  </div>

                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <FileText className="h-3.5 w-3.5" />
                      Observações
                    </div>
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {selectedDemanda.observacoes ||
                        "Nenhuma observação registrada."}
                    </p>
                  </div>
                </div>

                {/* Histórico de Tratativa */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <History className="h-4 w-4 text-zinc-500" />
                      Histórico de Tratativa (
                      {selectedDemanda.historico?.length || 0})
                    </h3>
                  </div>

                  {podeEditar && (
                    <form
                      onSubmit={handleAdicionarTratativa}
                      className="space-y-2"
                    >
                      <textarea
                        rows={2}
                        placeholder="Registrar nova tratativa, contato realizado ou anotação de negociação..."
                        value={tratativaTexto}
                        onChange={(e) => setTratativaTexto(e.target.value)}
                        className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-none"
                      />
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          disabled={addingTratativa || !tratativaTexto.trim()}
                        >
                          {addingTratativa ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Registrando...
                            </>
                          ) : (
                            <>
                              <MessageSquarePlus className="h-3.5 w-3.5" />
                              Registrar Tratativa
                            </>
                          )}
                        </Button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {(selectedDemanda.historico || []).length === 0 ? (
                      <p className="text-xs italic text-zinc-500 dark:text-zinc-400">
                        Nenhuma tratativa registrada até o momento.
                      </p>
                    ) : (
                      selectedDemanda.historico.map((item) => {
                        const tipoMeta =
                          HISTORICO_TIPO_LABELS[item.tipo] ||
                          HISTORICO_TIPO_LABELS.tratativa;

                        return (
                          <div
                            key={item.id}
                            className="rounded-lg border border-zinc-200/80 bg-white p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950 space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                                    tipoMeta.badgeClass
                                  )}
                                >
                                  {tipoMeta.label}
                                </span>
                                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                  {item.autorNome}
                                </span>
                              </div>
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {formatDataHora(item.criadoEm)}
                              </span>
                            </div>
                            <p className="text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                              {item.descricao}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MODO CRIAÇÃO / EDIÇÃO */}
            {(sheetMode === "create" || sheetMode === "edit") && (
              <form
                id="recrutamento-demanda-form"
                onSubmit={handleSubmitForm}
                className="space-y-5 pt-2"
              >
                {/* Nome e Razão Social */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="rec-nome">
                      Nome completo (mín. 2 nomes) *
                    </Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="rec-nome"
                        name="nome"
                        type="text"
                        required
                        placeholder="Ex.: João Carlos Ferreira"
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                    {nome.trim() && !nomeCheck.ok && (
                      <p className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        {nomeCheck.error}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="rec-razao">Razão Social (opcional)</Label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="rec-razao"
                        name="razaoSocial"
                        type="text"
                        placeholder="Ex.: Ferreira Prestação de Serviços Ltda"
                        value={razaoSocial}
                        onChange={(e) => setRazaoSocial(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {/* CPF e CNPJ (Obrigatório informar ao menos um) */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Documentação (CPF ou CNPJ obrigatório) *
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        (cpfDigits && cpfCheck.ok) ||
                          (cnpjDigits && cnpjCheck.ok)
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-zinc-500 dark:text-zinc-400"
                      )}
                    >
                      {(cpfDigits && cpfCheck.ok) ||
                      (cnpjDigits && cnpjCheck.ok)
                        ? "Documento válido informado"
                        : "Preencha pelo menos um documento válido"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="rec-cpf">CPF</Label>
                      <Input
                        id="rec-cpf"
                        name="cpf"
                        type="text"
                        inputMode="numeric"
                        maxLength={14}
                        placeholder="000.000.000-00"
                        value={cpfInput}
                        onChange={(e) =>
                          setCpfInput(formatCpfInput(e.target.value))
                        }
                        className="font-mono"
                      />
                      {cpfDigits && !cpfCheck.ok && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {cpfCheck.error}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="rec-cnpj">CNPJ</Label>
                      <Input
                        id="rec-cnpj"
                        name="cnpj"
                        type="text"
                        inputMode="numeric"
                        maxLength={18}
                        placeholder="00.000.000/0000-00"
                        value={cnpjInput}
                        onChange={(e) =>
                          setCnpjInput(formatCnpjInput(e.target.value))
                        }
                        className="font-mono"
                      />
                      {cnpjDigits && !cnpjCheck.ok && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {cnpjCheck.error}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Telefone */}
                <div className="space-y-2">
                  <Label htmlFor="rec-telefone">Telefone (com DDD) *</Label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      id="rec-telefone"
                      name="telefone"
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={15}
                      placeholder="(11) 99999-9999"
                      value={telefoneInput}
                      onChange={(e) =>
                        setTelefoneInput(formatTelefoneInput(e.target.value))
                      }
                      className="pl-9 font-mono"
                    />
                  </div>
                  {telDigits && !telefoneCheck.ok && (
                    <p className="text-[11px] text-red-600 dark:text-red-400">
                      {telefoneCheck.error}
                    </p>
                  )}
                </div>

                {/* Categorias (multi-seleção) */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5 text-zinc-500" />
                    Categorias (selecione uma ou mais) *
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {CATEGORIAS_RECRUTAMENTO.map((cat) => {
                      const active = categorias.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleToggleCategoria(cat.id)}
                          className={cn(
                            "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all cursor-pointer",
                            active
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
                          )}
                        >
                          <span>{cat.label}</span>
                          {active && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* CEP (busca automática de UF, cidade e GeoPoint) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="rec-cep" className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                      CEP (Opcional — preenche localidade)
                    </Label>
                    {(cep || cepAutoFilled.uf || cepAutoFilled.cidade) &&
                      !buscandoCep && (
                        <button
                          type="button"
                          onClick={handleLimparCep}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Limpar CEP
                        </button>
                      )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      id="rec-cep"
                      value={cep}
                      onChange={(e) => handleCepChange(e.target.value)}
                      placeholder="00000-000"
                      inputMode="numeric"
                      maxLength={9}
                      disabled={buscandoCep}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleBuscarCep()}
                      disabled={buscandoCep || onlyDigits(cep).length !== 8}
                      className="shrink-0"
                    >
                      {buscandoCep ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Buscando...
                        </>
                      ) : (
                        <>
                          <Search className="h-4 w-4" />
                          Buscar CEP
                        </>
                      )}
                    </Button>
                  </div>
                  {buscandoCep ? (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Consultando CEP... Os campos de UF e cidade ficam bloqueados durante a busca.
                    </p>
                  ) : cepInfo ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
                      <span className="truncate">{cepInfo}</span>
                      {localizacao ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                          <MapPin className="h-3 w-3" />
                          GeoPoint vinculado
                        </span>
                      ) : (
                        <span className="text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                          Sem coordenadas na base para este CEP
                        </span>
                      )}
                    </div>
                  ) : localizacao ? (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      GeoPoint salvo via CEP e pronto para envio aos Agentes de Campo.
                    </p>
                  ) : null}
                </div>

                {/* UF e Cidade (Componente reutilizável com BUSCA_CIDADES_URL) */}
                <UfCidadeSelect
                  uf={uf}
                  cidade={cidade}
                  onUfChange={setUf}
                  onCidadeChange={setCidade}
                  disabled={buscandoCep}
                  ufDisabled={cepAutoFilled.uf}
                  cidadeDisabled={cepAutoFilled.cidade}
                  required
                />

                {/* Criticidade e Tipo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Flame className="h-3.5 w-3.5 text-zinc-500" />
                      Criticidade *
                    </Label>
                    <div className="grid grid-cols-3 gap-2">
                      {CRITICIDADES_RECRUTAMENTO.map((crit) => {
                        const active = criticidade === crit.id;
                        return (
                          <button
                            key={crit.id}
                            type="button"
                            onClick={() => setCriticidade(crit.id)}
                            className={cn(
                              "rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                              active
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
                            )}
                          >
                            {crit.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-zinc-500" />
                      Tipo *
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      {TIPOS_RECRUTAMENTO.map((t) => {
                        const active = tipo === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTipo(t.id)}
                            className={cn(
                              "rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                              active
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300 dark:hover:bg-zinc-900"
                            )}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Status de Recrutamento (Stepper) */}
                <div className="space-y-2">
                  <Label>Status de Recrutamento (Stepper) *</Label>
                  <RecrutamentoStepper value={status} onChange={setStatus} />
                </div>

                {/* Observações */}
                <div className="space-y-2">
                  <Label htmlFor="rec-observacoes">Observações</Label>
                  <textarea
                    id="rec-observacoes"
                    name="observacoes"
                    rows={3}
                    placeholder="Detalhes da negociação, disponibilidade, estrutura do agente, anotações livres..."
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-none"
                  />
                </div>
              </form>
            )}
          </div>

          <SheetFooter className="sm:justify-between gap-2">
            {sheetMode === "view" && selectedDemanda ? (
              <React.Fragment key="footer-rec-view">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 self-center">
                  Atualizado em {formatDataHora(selectedDemanda.atualizadoEm)}
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-rec-view-close"
                    type="button"
                    variant="outline"
                    onClick={() => setSheetOpen(false)}
                  >
                    Fechar
                  </Button>
                  <Button
                    key="btn-rec-view-edit"
                    type="button"
                    disabled={!podeEditar}
                    onClick={handleEnterEditMode}
                    title={
                      !podeEditar
                        ? "Sem permissão para editar (editar_recrutamento_agentes = true)"
                        : "Editar pré-cadastro"
                    }
                    className={cn(
                      !podeEditar &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <Pencil className="h-4 w-4" />
                    Editar
                  </Button>
                </div>
              </React.Fragment>
            ) : sheetMode === "edit" && selectedDemanda ? (
              <React.Fragment key="footer-rec-edit">
                <div />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-rec-edit-cancel"
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => {
                      resetForm(selectedDemanda);
                      setSheetMode("view");
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    key="btn-rec-edit-submit"
                    type="submit"
                    form="recrutamento-demanda-form"
                    disabled={submitting || buscandoCep || !podeEditar}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      "Salvar Alterações"
                    )}
                  </Button>
                </div>
              </React.Fragment>
            ) : (
              <React.Fragment key="footer-rec-create">
                <div />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-rec-create-cancel"
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => setSheetOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    key="btn-rec-create-submit"
                    type="submit"
                    form="recrutamento-demanda-form"
                    disabled={submitting || buscandoCep || !podeCadastrar}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        Criar Pré-Cadastro
                      </>
                    )}
                  </Button>
                </div>
              </React.Fragment>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
