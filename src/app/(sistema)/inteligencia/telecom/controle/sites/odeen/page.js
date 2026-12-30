"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Radio,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  MapPin,
  ExternalLink,
  Copy,
  CheckCircle2,
  XCircle,
  Cpu,
  Shield,
  BatteryCharging,
  Wifi,
  Tag,
  Wrench,
  Cable,
  Building2,
  Server,
  Eye,
  X,
  SlidersHorizontal,
  AlertTriangle,
  Activity,
  Box,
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
import { BRASIL_UFS } from "@/constants/brasil-ufs";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

const API_ENDPOINT = "/api/inteligencia/telecom/controle/sites/odeen";
const SITES_PAGE_SIZE = 20;

const STATUS_TABS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "inativos", label: "Inativos" },
];

const INFRA_ITEMS = [
  {
    key: "bateriaEstacionaria",
    label: "Bateria Estacionária",
    icon: BatteryCharging,
  },
  { key: "fibraOtica", label: "Fibra Ótica", icon: Cable },
  { key: "4g", label: "4G", icon: Wifi },
  { key: "tagMunin", label: "Tag Munin", icon: Tag },
  {
    key: "suportePistaoMenor",
    label: "Suporte Pistão Menor",
    icon: Wrench,
  },
];

const TIPOS_PROTECAO_OPCOES = [
  "CP ZERO VISION",
  "MONINT",
  "MONINT II",
  "OLTP FLASH",
  "OLTP FULL",
  "TOWER PROTECTION",
];

const EQUIPAMENTOS_PROTEGIDOS_OPCOES = [
  "OLT",
  "SITE",
  "BIOSITE",
  "BATERIA",
  "AGREGADOR",
];

function getSiteEquipamentosList(equipamentosProtegidos) {
  if (!equipamentosProtegidos || typeof equipamentosProtegidos !== "object") {
    return [];
  }
  if (Array.isArray(equipamentosProtegidos.equipamentos)) {
    return equipamentosProtegidos.equipamentos.filter(Boolean);
  }
  if (
    typeof equipamentosProtegidos.equipamento === "string" &&
    equipamentosProtegidos.equipamento.trim()
  ) {
    return equipamentosProtegidos.equipamento
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function formatCentavosToMoeda(centavos) {
  const num = Number(centavos);
  if (!Number.isFinite(num) || num <= 0) return "";
  const padded = String(Math.trunc(num)).padStart(3, "0");
  const intPart = padded.slice(0, -2).replace(/^0+/, "") || "0";
  const decPart = padded.slice(-2);
  return `R$${intPart},${decPart}`;
}

function parseMoedaToCentavos(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function formatValorEquipamentosInput(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  const padded = digits.padStart(3, "0");
  const intPart = padded.slice(0, -2).replace(/^0+/, "") || "0";
  const decPart = padded.slice(-2);
  return `R$${intPart},${decPart}`;
}

const DEFAULT_INFRA = {
  bateriaEstacionaria: false,
  fibraOtica: false,
  "4g": false,
  tagMunin: false,
  suportePistaoMenor: false,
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

function getMapsUrl(latlong) {
  if (
    !latlong ||
    typeof latlong.latitude !== "number" ||
    typeof latlong.longitude !== "number"
  ) {
    return null;
  }
  return `https://www.google.com/maps?q=${latlong.latitude},${latlong.longitude}`;
}

function getMapsEmbedUrl(latlong) {
  if (
    !latlong ||
    typeof latlong.latitude !== "number" ||
    typeof latlong.longitude !== "number"
  ) {
    return null;
  }
  return `https://maps.google.com/maps?q=${latlong.latitude},${latlong.longitude}&hl=pt-BR&z=16&output=embed`;
}

function getCriticidadeBadgeClass(nivel) {
  const n = Number(nivel) || 1;
  if (n >= 4) {
    return "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400";
  }
  if (n === 3) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  }
  return "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400";
}

export default function SitesOdeenPage() {
  const { apiFetch } = useApiAuth();

  const [sites, setSites] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);

  const podeGerenciarSites = Boolean(minhasPermissoes?.pode_gerenciar_sites);

  // Clientes carregados sob demanda ao abrir o formulário
  const [clientesAux, setClientesAux] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(false);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [msanFilter, setMsanFilter] = useState("");
  const [armarioFilter, setArmarioFilter] = useState("");
  const [clienteFilter, setClienteFilter] = useState("");
  const [ufFilter, setUfFilter] = useState("");
  const [equipamentoFilter, setEquipamentoFilter] = useState("");
  const [tipoProtecaoFilter, setTipoProtecaoFilter] = useState("");
  const [monitoramentoFilter, setMonitoramentoFilter] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  // Modal de Verificação do Site (Mapa + Detalhes + Dispositivos)
  const [modalSite, setModalSite] = useState(null);

  useEscapeToClose(Boolean(modalSite), () => setModalSite(null));

  // Sheet de Criação / Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [editingSite, setEditingSite] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Campos do Formulário
  const [nome, setNome] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [armario, setArmario] = useState("");
  const [msan, setMsan] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [clienteNome, setClienteNome] = useState("");
  const [criticidade, setCriticidade] = useState("1");
  const [detentora, setDetentora] = useState("");
  const [monitoramento, setMonitoramento] = useState("");
  const [tipoProtecao, setTipoProtecao] = useState("");
  const [equipamentosProtegidosSel, setEquipamentosProtegidosSel] = useState([]);
  const [valorEquipamentos, setValorEquipamentos] = useState("");
  const [enderecoExtenso, setEnderecoExtenso] = useState("");
  const [enderecoUf, setEnderecoUf] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [sci2Kit, setSci2Kit] = useState("");
  const [sci2Uid, setSci2Uid] = useState("");
  const [infraestrutura, setInfraestrutura] = useState({ ...DEFAULT_INFRA });
  const [dispositivos, setDispositivos] = useState({});

  // Novo dispositivo no formulário
  const [novoDispNome, setNovoDispNome] = useState("");
  const [novoDispTipo, setNovoDispTipo] = useState("");
  const [novoDispQtd, setNovoDispQtd] = useState("1");
  const [novoDispAtivo, setNovoDispAtivo] = useState(true);

  const carregarSites = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoadingList(true);
      try {
        const response = await apiFetch(API_ENDPOINT, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error("Erro ao carregar sites", {
            description:
              data.error || "Não foi possível consultar os sites Odeen.",
          });
          return;
        }

        setSites(data.sites || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        toast.error("Falha de conexão", {
          description: "Não foi possível consultar os sites cadastrados.",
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
          toast.error("Erro ao carregar sites", {
            description:
              data.error || "Não foi possível consultar os sites Odeen.",
          });
          setLoadingList(false);
          return;
        }

        setSites(data.sites || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os sites cadastrados.",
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

  // Busca clientes apenas sob demanda ao abrir o formulário
  const carregarClientesSobDemanda = useCallback(async () => {
    if (clientesAux.length > 0) return;
    setLoadingClientes(true);
    try {
      const response = await apiFetch(`${API_ENDPOINT}?scope=clientes`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();
      if (response.ok && Array.isArray(data.clientes)) {
        setClientesAux(data.clientes);
      }
    } catch {
      toast.error("Erro ao carregar clientes", {
        description: "Não foi possível buscar a lista de clientes.",
      });
    } finally {
      setLoadingClientes(false);
    }
  }, [apiFetch, clientesAux.length]);

  const resetForm = () => {
    setNome("");
    setAtivo(true);
    setArmario("");
    setMsan("");
    setClienteId("");
    setClienteNome("");
    setCriticidade("1");
    setDetentora("");
    setMonitoramento("");
    setTipoProtecao("");
    setEquipamentosProtegidosSel([]);
    setValorEquipamentos("");
    setEnderecoExtenso("");
    setEnderecoUf("");
    setLatitude("");
    setLongitude("");
    setSci2Kit("");
    setSci2Uid("");
    setInfraestrutura({ ...DEFAULT_INFRA });
    setDispositivos({});
    setNovoDispNome("");
    setNovoDispTipo("");
    setNovoDispQtd("1");
    setNovoDispAtivo(true);
  };

  const handleOpenCreateSheet = () => {
    if (!podeGerenciarSites) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão pode_gerenciar_sites para cadastrar sites.",
      });
      return;
    }
    resetForm();
    setSheetMode("create");
    setEditingSite(null);
    setSheetOpen(true);
    carregarClientesSobDemanda();
  };

  const handleOpenEditSheet = (site) => {
    if (!podeGerenciarSites) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão pode_gerenciar_sites para editar sites.",
      });
      return;
    }
    setSheetMode("edit");
    setEditingSite(site);
    setNome(site.nome || "");
    setAtivo(site.ativo !== false);
    setArmario(site.armario || "");
    setMsan(site.msan || "");
    setClienteId(site.clienteId || "");
    setClienteNome(site.clienteNome || "");
    setCriticidade(String(site.criticidade ?? 1));
    setDetentora(site.detentora || "");
    setMonitoramento(site.monitoramento || "");
    setTipoProtecao(site.tipoProtecao || "");
    setEquipamentosProtegidosSel(
      getSiteEquipamentosList(site.equipamentosProtegidos)
    );
    setValorEquipamentos(
      site.valorEquipamentos > 0
        ? formatCentavosToMoeda(site.valorEquipamentos)
        : ""
    );
    setEnderecoExtenso(site.endereco?.extenso || "");
    setEnderecoUf(site.endereco?.uf || "");
    setLatitude(
      typeof site.endereco?.latlong?.latitude === "number"
        ? String(site.endereco.latlong.latitude)
        : ""
    );
    setLongitude(
      typeof site.endereco?.latlong?.longitude === "number"
        ? String(site.endereco.latlong.longitude)
        : ""
    );
    setSci2Kit(site.sci2?.kit || "");
    setSci2Uid(site.sci2?.uid || "");
    setInfraestrutura({
      ...DEFAULT_INFRA,
      ...(site.infraestrutura || {}),
    });
    setDispositivos(
      site.dispositivos ? JSON.parse(JSON.stringify(site.dispositivos)) : {}
    );
    setNovoDispNome("");
    setNovoDispTipo("");
    setNovoDispQtd("1");
    setNovoDispAtivo(true);
    setModalSite(null);
    setSheetOpen(true);
    carregarClientesSobDemanda();
  };

  const handleAddDispositivo = () => {
    const key = novoDispNome.trim();
    if (!key) {
      toast.error("Nome do dispositivo obrigatório", {
        description: "Informe o nome identificador do dispositivo.",
      });
      return;
    }
    if (dispositivos[key]) {
      toast.error("Dispositivo já existe", {
        description: `Já existe um dispositivo chamado "${key}" neste site.`,
      });
      return;
    }
    const qtd = Math.max(0, Number.parseInt(novoDispQtd, 10) || 1);
    setDispositivos((prev) => ({
      ...prev,
      [key]: {
        criadoEm: new Date().toISOString(),
        ativo: novoDispAtivo,
        tipo: novoDispTipo.trim(),
        quantidade: qtd,
      },
    }));
    setNovoDispNome("");
    setNovoDispTipo("");
    setNovoDispQtd("1");
    setNovoDispAtivo(true);
  };

  const handleToggleDispositivoAtivo = (key) => {
    setDispositivos((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ativo: !prev[key]?.ativo,
      },
    }));
  };

  const handleRemoveDispositivo = (key) => {
    setDispositivos((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!podeGerenciarSites) return;

    if (!nome.trim()) {
      toast.error("Nome obrigatório", {
        description: "Informe o nome do site.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...(sheetMode === "edit" && editingSite?.id
          ? { id: editingSite.id }
          : {}),
        ativo,
        nome: nome.trim(),
        armario: armario.trim(),
        msan: msan.trim(),
        clienteId: clienteId.trim(),
        clienteNome: clienteNome.trim(),
        criticidade: Number.parseInt(criticidade, 10) || 1,
        detentora: detentora.trim(),
        monitoramento: monitoramento.trim(),
        tipoProtecao: tipoProtecao.trim(),
        infraestrutura,
        dispositivos,
        endereco: {
          extenso: enderecoExtenso.trim(),
          uf: enderecoUf.trim(),
          latlong:
            latitude.trim() !== "" && longitude.trim() !== ""
              ? {
                  latitude: latitude.trim(),
                  longitude: longitude.trim(),
                }
              : null,
        },
        equipamentosProtegidos: {
          equipamento: equipamentosProtegidosSel.join(", "),
          equipamentos: equipamentosProtegidosSel,
        },
        valorEquipamentos: parseMoedaToCentavos(valorEquipamentos),
        sci2: {
          kit: sci2Kit.trim(),
          uid: sci2Uid.trim(),
        },
      };

      const method = sheetMode === "edit" ? "PATCH" : "POST";
      const response = await apiFetch(API_ENDPOINT, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.title || "Erro ao salvar site", {
          description: data.error || "Não foi possível salvar o registro.",
        });
        return;
      }

      toast.success(
        sheetMode === "edit"
          ? "Site atualizado com sucesso"
          : "Site cadastrado com sucesso",
        {
          description: `Site "${data.site?.nome || nome}" salvo.`,
        }
      );

      setSheetOpen(false);
      await carregarSites({ silent: true });
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao se comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSite = async (site) => {
    if (!podeGerenciarSites) {
      toast.error("Acesso negado", {
        description:
          "Você precisa da permissão pode_gerenciar_sites para excluir sites.",
      });
      return;
    }

    if (
      !window.confirm(
        `Deseja realmente excluir o site "${site.nome}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setDeletingId(site.id);
    try {
      const response = await apiFetch(
        `${API_ENDPOINT}?id=${encodeURIComponent(site.id)}`,
        {
          method: "DELETE",
        }
      );
      const data = await response.json();
      if (!response.ok) {
        toast.error("Erro ao excluir site", {
          description: data.error || "Não foi possível excluir o site.",
        });
        return;
      }

      toast.success("Site excluído", {
        description: `O site "${site.nome}" foi removido.`,
      });
      if (modalSite?.id === site.id) {
        setModalSite(null);
      }
      setSites((prev) => prev.filter((item) => item.id !== site.id));
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível excluir o site.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyCoords = (latlong) => {
    if (!latlong) return;
    const text = `${latlong.latitude}, ${latlong.longitude}`;
    navigator.clipboard?.writeText(text);
    toast.success("Coordenadas copiadas", { description: text });
  };

  const handlePasteCoords = (val) => {
    const match = String(val || "").match(
      /(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)/
    );
    if (match) {
      setLatitude(match[1].replace(",", "."));
      setLongitude(match[2].replace(",", "."));
    } else {
      setLatitude(val);
    }
  };

  const toggleEquipamentoProtegido = (item) => {
    setEquipamentosProtegidosSel((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  // Opções dinâmicas para filtros baseadas nos sites carregados
  const filterOptions = useMemo(() => {
    const clientesSet = new Set();
    const ufsSet = new Set();
    const equipSet = new Set(EQUIPAMENTOS_PROTEGIDOS_OPCOES);
    const protecaoSet = new Set(TIPOS_PROTECAO_OPCOES);
    const monitSet = new Set();

    for (const s of sites) {
      if (s.clienteNome) clientesSet.add(s.clienteNome);
      if (s.endereco?.uf) ufsSet.add(s.endereco.uf);
      for (const eq of getSiteEquipamentosList(s.equipamentosProtegidos)) {
        equipSet.add(eq);
      }
      if (s.tipoProtecao) protecaoSet.add(s.tipoProtecao);
      if (s.monitoramento) monitSet.add(s.monitoramento);
    }

    const toOpts = (set) =>
      Array.from(set)
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((v) => ({ value: v, label: v }));

    return {
      clientes: toOpts(clientesSet),
      ufs: toOpts(ufsSet),
      equipamentos: toOpts(equipSet),
      tiposProtecao: toOpts(protecaoSet),
      monitoramentos: toOpts(monitSet),
    };
  }, [sites]);

  const clienteSelectOptions = useMemo(() => {
    const opts = clientesAux.map((c) => ({
      value: c.id,
      label: c.nome,
    }));
    if (
      clienteId &&
      clienteNome &&
      !opts.some((o) => o.value === clienteId)
    ) {
      opts.unshift({ value: clienteId, label: clienteNome });
    }
    return opts;
  }, [clientesAux, clienteId, clienteNome]);

  const ufSelectOptions = useMemo(
    () =>
      BRASIL_UFS.map((u) => ({
        value: u.value,
        label: u.sigla,
        description: u.nome,
      })),
    []
  );

  const hasActiveFilters = Boolean(
    searchQuery ||
      statusFilter !== "todos" ||
      msanFilter ||
      armarioFilter ||
      clienteFilter ||
      ufFilter ||
      equipamentoFilter ||
      tipoProtecaoFilter ||
      monitoramentoFilter
  );

  const clearAllFilters = () => {
    setSearchQuery("");
    setStatusFilter("todos");
    setMsanFilter("");
    setArmarioFilter("");
    setClienteFilter("");
    setUfFilter("");
    setEquipamentoFilter("");
    setTipoProtecaoFilter("");
    setMonitoramentoFilter("");
  };

  const sitesFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    const msanTerm = msanFilter.toLowerCase().trim();
    const armarioTerm = armarioFilter.toLowerCase().trim();

    return sites.filter((s) => {
      if (statusFilter === "ativos" && !s.ativo) return false;
      if (statusFilter === "inativos" && s.ativo) return false;

      if (msanTerm && !s.msan?.toLowerCase().includes(msanTerm)) return false;
      if (armarioTerm && !s.armario?.toLowerCase().includes(armarioTerm))
        return false;
      if (clienteFilter && s.clienteNome !== clienteFilter) return false;
      if (ufFilter && s.endereco?.uf !== ufFilter) return false;
      if (
        equipamentoFilter &&
        !getSiteEquipamentosList(s.equipamentosProtegidos).includes(
          equipamentoFilter
        )
      )
        return false;
      if (tipoProtecaoFilter && s.tipoProtecao !== tipoProtecaoFilter)
        return false;
      if (monitoramentoFilter && s.monitoramento !== monitoramentoFilter)
        return false;

      if (!termo) return true;

      return (
        s.nome?.toLowerCase().includes(termo) ||
        s.msan?.toLowerCase().includes(termo) ||
        s.armario?.toLowerCase().includes(termo) ||
        s.clienteNome?.toLowerCase().includes(termo) ||
        s.detentora?.toLowerCase().includes(termo) ||
        s.endereco?.extenso?.toLowerCase().includes(termo) ||
        s.endereco?.uf?.toLowerCase().includes(termo) ||
        s.equipamentosProtegidos?.equipamento?.toLowerCase().includes(termo) ||
        s.tipoProtecao?.toLowerCase().includes(termo) ||
        s.monitoramento?.toLowerCase().includes(termo) ||
        s.sci2?.kit?.toLowerCase().includes(termo)
      );
    });
  }, [
    sites,
    searchQuery,
    statusFilter,
    msanFilter,
    armarioFilter,
    clienteFilter,
    ufFilter,
    equipamentoFilter,
    tipoProtecaoFilter,
    monitoramentoFilter,
  ]);

  const [currentPage, setCurrentPage] = useState(1);

  const totalPages = Math.max(
    1,
    Math.ceil(sitesFiltrados.length / SITES_PAGE_SIZE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const sitesPaginados = useMemo(() => {
    const start = (safeCurrentPage - 1) * SITES_PAGE_SIZE;
    return sitesFiltrados.slice(start, start + SITES_PAGE_SIZE);
  }, [sitesFiltrados, safeCurrentPage]);

  const kpis = useMemo(() => {
    let ativos = 0;
    let inativos = 0;
    let totalDispositivos = 0;

    for (const s of sites) {
      if (s.ativo) ativos += 1;
      else inativos += 1;
      totalDispositivos += Object.keys(s.dispositivos || {}).length;
    }

    return {
      total: sites.length,
      ativos,
      inativos,
      totalDispositivos,
    };
  }, [sites]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="telecom-sites-odeen-header"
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
            <span>Controle</span>
            <span>&bull;</span>
            <span>Sites Odeen</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
              <Radio className="h-5 w-5" />
            </span>
            Sites Odeen
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Cadastro, consulta e verificação georreferenciada de sites, kits
            instalados, infraestrutura e dispositivos vinculados.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => carregarSites()}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="telecom-sites-odeen-new"
            disabled={!podeGerenciarSites}
            onClick={handleOpenCreateSheet}
            title={
              !podeGerenciarSites
                ? "Requer permissão pode_gerenciar_sites"
                : "Cadastrar novo site"
            }
            className={cn(
              "bg-blue-600 text-white dark:text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500",
              !podeGerenciarSites &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Cadastrar Site
          </Button>
        </div>
      </motion.div>

      {/* Cards de Resumo */}
      <motion.div
        data-tour="telecom-sites-odeen-kpis"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.03 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Total de Sites
              </p>
              <p className="text-2xl font-bold text-zinc-950 dark:text-zinc-50 mt-1">
                {kpis.total}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Server className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Sites Ativos
              </p>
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
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Sites Inativos
              </p>
              <p className="text-2xl font-bold text-zinc-600 dark:text-zinc-400 mt-1">
                {kpis.inativos}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-500/10 text-zinc-500 dark:text-zinc-400">
              <XCircle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Dispositivos Vinculados
              </p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {kpis.totalDispositivos}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Cpu className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Card Principal: Filtros e Tabela */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.06 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader
            data-tour="telecom-sites-odeen-filters"
            className="pb-4 space-y-4"
          >
            {/* Linha superior: Tabs de status + Busca rápida + Botão filtros */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
                  {STATUS_TABS.map((tab) => {
                    const active = statusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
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

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  className={cn(
                    "h-9 text-xs",
                    showAdvancedFilters &&
                      "border-blue-500/40 bg-blue-500/5 text-blue-600 dark:text-blue-400"
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filtros
                </Button>

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearAllFilters}
                    className="h-9 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Limpar
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por nome, MSAN, armário, endereço, kit..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  <strong>{sitesFiltrados.length}</strong> site(s)
                </span>
              </div>
            </div>

            {/* Filtros específicos solicitados */}
            {showAdvancedFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    MSAN
                  </Label>
                  <Input
                    value={msanFilter}
                    onChange={(e) => setMsanFilter(e.target.value)}
                    placeholder="Filtrar MSAN..."
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Armário
                  </Label>
                  <Input
                    value={armarioFilter}
                    onChange={(e) => setArmarioFilter(e.target.value)}
                    placeholder="Filtrar armário..."
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Cliente
                  </Label>
                  <SearchableSelect
                    value={clienteFilter}
                    onValueChange={setClienteFilter}
                    options={filterOptions.clientes}
                    placeholder="Todos os clientes"
                    searchPlaceholder="Buscar cliente..."
                    emptyMessage="Nenhum cliente encontrado."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    UF
                  </Label>
                  <SearchableSelect
                    value={ufFilter}
                    onValueChange={setUfFilter}
                    options={filterOptions.ufs}
                    placeholder="Todas as UFs"
                    searchPlaceholder="Buscar UF..."
                    emptyMessage="Nenhuma UF encontrada."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Equipamento Protegido
                  </Label>
                  <SearchableSelect
                    value={equipamentoFilter}
                    onValueChange={setEquipamentoFilter}
                    options={filterOptions.equipamentos}
                    placeholder="Todos os equipamentos"
                    searchPlaceholder="Buscar equipamento..."
                    emptyMessage="Nenhum equipamento encontrado."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Tipo de Proteção
                  </Label>
                  <SearchableSelect
                    value={tipoProtecaoFilter}
                    onValueChange={setTipoProtecaoFilter}
                    options={filterOptions.tiposProtecao}
                    placeholder="Todos os tipos"
                    searchPlaceholder="Buscar tipo de proteção..."
                    emptyMessage="Nenhum tipo encontrado."
                    allowClear
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-[11px] uppercase tracking-wider text-zinc-500">
                    Monitoramento
                  </Label>
                  <SearchableSelect
                    value={monitoramentoFilter}
                    onValueChange={setMonitoramentoFilter}
                    options={filterOptions.monitoramentos}
                    placeholder="Todos os monitoramentos"
                    searchPlaceholder="Buscar monitoramento..."
                    emptyMessage="Nenhum monitoramento encontrado."
                    allowClear
                  />
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent data-tour="telecom-sites-odeen-table" className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                <span className="text-xs">Carregando sites Odeen...</span>
              </div>
            ) : sitesFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Radio className="h-8 w-8 text-blue-500/70 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum site encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {hasActiveFilters
                    ? "Ajuste ou limpe os filtros para visualizar outros sites."
                    : 'Clique em "Cadastrar Site" para adicionar o primeiro registro.'}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Site / Detentora</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>MSAN / Armário</TableHead>
                      <TableHead>UF / Endereço</TableHead>
                      <TableHead>Proteção / Monitoramento</TableHead>
                      <TableHead className="text-center">Dispositivos</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sitesPaginados.map((site) => {
                      const dispositivosEntries = Object.entries(
                        site.dispositivos || {}
                      );
                      const dispositivosAtivos = dispositivosEntries.filter(
                        ([, d]) => d?.ativo !== false
                      ).length;
                      const isDeleting = deletingId === site.id;

                      return (
                        <TableRow
                          key={site.id}
                          onClick={() => setModalSite(site)}
                          className="cursor-pointer transition-colors hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                        >
                          <TableCell>
                            <div className="flex items-start gap-2.5">
                              <span
                                className={cn(
                                  "mt-1 h-2.5 w-2.5 rounded-full shrink-0",
                                  site.ativo
                                    ? "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]"
                                    : "bg-zinc-400 dark:bg-zinc-600"
                                )}
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 truncate">
                                  {site.nome}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  {site.detentora && (
                                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                                      {site.detentora}
                                    </span>
                                  )}
                                  <span
                                    className={cn(
                                      "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                      getCriticidadeBadgeClass(site.criticidade)
                                    )}
                                  >
                                    Crit. {site.criticidade ?? 1}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                              {site.clienteNome || "—"}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs space-y-0.5">
                              <p className="font-mono font-medium text-blue-600 dark:text-blue-400">
                                {site.msan || "—"}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400">
                                Arm: {site.armario || "—"}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs space-y-0.5 max-w-[220px]">
                              <span className="inline-flex items-center gap-1 rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                                <MapPin className="h-3 w-3 text-blue-500" />
                                {site.endereco?.uf || "—"}
                              </span>
                              <p className="text-zinc-500 dark:text-zinc-400 truncate">
                                {site.endereco?.extenso || "Sem endereço"}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="text-xs space-y-0.5">
                              <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                {site.tipoProtecao || "—"}
                              </p>
                              <p className="text-zinc-500 dark:text-zinc-400 truncate max-w-[180px]">
                                {site.equipamentosProtegidos?.equipamento ||
                                  site.monitoramento ||
                                  "—"}
                              </p>
                            </div>
                          </TableCell>

                          <TableCell className="text-center">
                            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                              <Cpu className="h-3 w-3" />
                              {dispositivosAtivos}/{dispositivosEntries.length}
                            </span>
                          </TableCell>

                          <TableCell className="text-center">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                                site.ativo
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                              )}
                            >
                              {site.ativo ? "Ativo" : "Inativo"}
                            </span>
                          </TableCell>

                          <TableCell
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                title="Verificar site no mapa"
                                onClick={() => setModalSite(site)}
                                className="text-blue-600 hover:text-blue-700 hover:bg-blue-500/10 dark:text-blue-400"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>

                              {podeGerenciarSites && (
                                <>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    title="Editar site"
                                    onClick={() => handleOpenEditSheet(site)}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    title="Excluir site"
                                    disabled={isDeleting}
                                    onClick={() => handleDeleteSite(site)}
                                    className="text-red-600 hover:text-red-700 hover:bg-red-500/10 dark:text-red-400"
                                  >
                                    {isDeleting ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-4 w-4" />
                                    )}
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            {!loadingList && sitesFiltrados.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Mostrando{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {(safeCurrentPage - 1) * SITES_PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {Math.min(
                      safeCurrentPage * SITES_PAGE_SIZE,
                      sitesFiltrados.length
                    )}
                  </strong>{" "}
                  de{" "}
                  <strong className="text-zinc-900 dark:text-zinc-100">
                    {sitesFiltrados.length}
                  </strong>{" "}
                  site(s)
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeCurrentPage <= 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                    className="h-8 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </Button>

                  <span className="px-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Página{" "}
                    <strong className="text-blue-600 dark:text-blue-400">
                      {safeCurrentPage}
                    </strong>{" "}
                    de <strong>{totalPages}</strong>
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1))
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
      </motion.div>

      {/* Modal de Verificação do Site (Mapa Google Maps + Detalhes + Dispositivos) */}
      <AnimatePresence>
        {modalSite && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalSite(null)}
              className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            >
              {/* Header do Modal */}
              <div className="sticky top-0 z-20 flex items-start justify-between gap-4 border-b border-zinc-200 bg-white/95 px-6 py-5 backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950/95">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                      <Radio className="h-3.5 w-3.5" />
                      Verificação de Site
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        modalSite.ativo
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                      )}
                    >
                      {modalSite.ativo ? "Site Ativo" : "Site Inativo"}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                        getCriticidadeBadgeClass(modalSite.criticidade)
                      )}
                    >
                      Criticidade {modalSite.criticidade ?? 1}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight">
                    {modalSite.nome}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cliente: <strong>{modalSite.clienteNome || "—"}</strong>{" "}
                    &bull; Detentora:{" "}
                    <strong>{modalSite.detentora || "—"}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {podeGerenciarSites && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenEditSheet(modalSite)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalSite(null)}
                    aria-label="Fechar modal"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Corpo do Modal */}
              <div className="p-6 space-y-6">
                {/* Mapa Integrado Google Maps */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-100 dark:bg-zinc-900">
                  {getMapsEmbedUrl(modalSite.endereco?.latlong) ? (
                    <iframe
                      title={`Mapa de ${modalSite.nome}`}
                      src={getMapsEmbedUrl(modalSite.endereco.latlong)}
                      className="w-full h-72 border-0"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-56 text-zinc-500 dark:text-zinc-400 gap-2">
                      <AlertTriangle className="h-7 w-7 text-amber-500" />
                      <p className="text-sm font-medium">
                        Coordenadas não cadastradas para este site
                      </p>
                      <p className="text-xs">
                        Adicione latitude e longitude para visualizar o mapa
                        integrado.
                      </p>
                    </div>
                  )}
                </div>

                {/* Grade de Informações Principais */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Endereço e Coordenadas */}
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        Localização &amp; Endereço
                      </h3>
                      {modalSite.endereco?.uf && (
                        <span className="rounded bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                          {modalSite.endereco.uf}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-zinc-800 dark:text-zinc-200">
                      {modalSite.endereco?.extenso || "Endereço não informado"}
                    </p>

                    <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Coordenadas:{" "}
                        </span>
                        <span className="font-mono font-medium">
                          {modalSite.endereco?.latlong
                            ? `${modalSite.endereco.latlong.latitude}, ${modalSite.endereco.latlong.longitude}`
                            : "Não informadas"}
                        </span>
                      </div>

                      {modalSite.endereco?.latlong && (
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() =>
                              handleCopyCoords(modalSite.endereco.latlong)
                            }
                          >
                            <Copy className="h-3 w-3" />
                            Copiar
                          </Button>
                          <a
                            href={getMapsUrl(modalSite.endereco.latlong)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
                          >
                            Abrir no Maps
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Kit Instalado, MSAN, Armário e Proteção */}
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                      <Box className="h-3.5 w-3.5" />
                      Dados Técnicos &amp; Kit Instalado
                    </h3>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">MSAN</p>
                        <p className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.msan || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Armário
                        </p>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.armario || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Kit Instalado (SCI2)
                        </p>
                        <p className="font-semibold text-blue-600 dark:text-blue-400 mt-0.5">
                          {modalSite.sci2?.kit || "—"}
                        </p>
                        {modalSite.sci2?.uid && (
                          <p className="font-mono text-[11px] text-zinc-500">
                            UID: {modalSite.sci2.uid}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Monitoramento
                        </p>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.monitoramento || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Tipo de Proteção
                        </p>
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {modalSite.tipoProtecao || "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Equipamento Protegido
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {getSiteEquipamentosList(
                            modalSite.equipamentosProtegidos
                          ).length > 0 ? (
                            getSiteEquipamentosList(
                              modalSite.equipamentosProtegidos
                            ).map((eq) => (
                              <span
                                key={eq}
                                className="inline-flex items-center rounded border border-blue-500/30 bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400"
                              >
                                {eq}
                              </span>
                            ))
                          ) : (
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                              —
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <p className="text-zinc-500 dark:text-zinc-400">
                          Valor dos Equipamentos
                        </p>
                        <p className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {modalSite.valorEquipamentos > 0
                            ? formatCentavosToMoeda(modalSite.valorEquipamentos)
                            : "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Infraestrutura */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5" />
                    Infraestrutura do Site
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {INFRA_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const enabled = Boolean(
                        modalSite.infraestrutura?.[item.key]
                      );
                      return (
                        <span
                          key={item.key}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium",
                            enabled
                              ? "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                              : "border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {item.label}
                          {enabled ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Dispositivos Vinculados ao Site */}
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                      <Cpu className="h-3.5 w-3.5" />
                      Dispositivos Vinculados ao Site
                    </h3>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {Object.keys(modalSite.dispositivos || {}).length}{" "}
                      registro(s)
                    </span>
                  </div>

                  {Object.keys(modalSite.dispositivos || {}).length === 0 ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-lg">
                      Nenhum dispositivo vinculado a este site.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Object.entries(modalSite.dispositivos).map(
                        ([dispNome, disp]) => (
                          <div
                            key={dispNome}
                            className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 bg-zinc-50/50 dark:bg-zinc-900/40"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {dispNome}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                Tipo: <strong>{disp?.tipo || "—"}</strong>{" "}
                                &bull; Qtd:{" "}
                                <strong>{disp?.quantidade ?? 1}</strong>
                              </p>
                              {disp?.criadoEm && (
                                <p className="text-[11px] text-zinc-400 mt-0.5">
                                  Adicionado em {formatDataHora(disp.criadoEm)}
                                </p>
                              )}
                            </div>

                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold shrink-0",
                                disp?.ativo !== false
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                              )}
                            >
                              {disp?.ativo !== false ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  Ativo
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3 w-3" />
                                  Inativo
                                </>
                              )}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Rodapé de auditoria */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
                  <span>Criado em: {formatDataHora(modalSite.criadoEm)}</span>
                  <span>
                    Atualizado em: {formatDataHora(modalSite.atualizadoEm)}
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Sheet de Cadastro / Edição (somente pode_gerenciar_sites) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <form onSubmit={handleSubmit} className="flex flex-col h-full">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <Radio className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                {sheetMode === "edit" ? "Editar Site Odeen" : "Cadastrar Site Odeen"}
              </SheetTitle>
              <SheetDescription>
                Preencha os dados cadastrais, localização, infraestrutura e
                dispositivos vinculados ao site.
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto py-5 space-y-6 pr-1">
              {/* Identificação */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  Identificação do Site
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8 space-y-1.5">
                    <Label htmlFor="site-nome">Nome do Site *</Label>
                    <Input
                      id="site-nome"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Ex: SITE-SP-001"
                      required
                    />
                  </div>

                  <div className="sm:col-span-4 space-y-1.5">
                    <Label>Status</Label>
                    <button
                      type="button"
                      onClick={() => setAtivo((v) => !v)}
                      className={cn(
                        "w-full h-9 rounded-md border px-3 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer",
                        ativo
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                      )}
                    >
                      {ativo ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ativo
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5" />
                          Inativo
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Cliente</Label>
                    <SearchableSelect
                      value={clienteId}
                      onValueChange={(val) => {
                        setClienteId(val);
                        const found = clientesAux.find((c) => c.id === val);
                        setClienteNome(found?.nome || "");
                      }}
                      options={clienteSelectOptions}
                      placeholder={
                        loadingClientes
                          ? "Carregando clientes..."
                          : "Selecione o cliente..."
                      }
                      searchPlaceholder="Buscar cliente..."
                      emptyMessage="Nenhum cliente encontrado."
                      allowClear
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-detentora">Detentora</Label>
                    <Input
                      id="site-detentora"
                      value={detentora}
                      onChange={(e) => setDetentora(e.target.value)}
                      placeholder="Ex: American Tower"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="site-msan">MSAN</Label>
                    <Input
                      id="site-msan"
                      value={msan}
                      onChange={(e) => setMsan(e.target.value)}
                      placeholder="Código MSAN"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-armario">Armário</Label>
                    <Input
                      id="site-armario"
                      value={armario}
                      onChange={(e) => setArmario(e.target.value)}
                      placeholder="Identificação do armário"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-criticidade">Criticidade (1-5)</Label>
                    <Input
                      id="site-criticidade"
                      type="number"
                      min={1}
                      max={10}
                      value={criticidade}
                      onChange={(e) => setCriticidade(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Proteção, Monitoramento e SCI2 */}
              <div className="space-y-4 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" />
                  Proteção, Monitoramento &amp; SCI2
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Tipo de Proteção</Label>
                    <SearchableSelect
                      value={tipoProtecao}
                      onValueChange={setTipoProtecao}
                      options={TIPOS_PROTECAO_OPCOES.map((tp) => ({
                        value: tp,
                        label: tp,
                      }))}
                      placeholder="Selecione o tipo de proteção..."
                      searchPlaceholder="Buscar tipo..."
                      emptyMessage="Nenhum tipo encontrado."
                      allowClear
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-monitoramento">Monitoramento</Label>
                    <Input
                      id="site-monitoramento"
                      value={monitoramento}
                      onChange={(e) => setMonitoramento(e.target.value)}
                      placeholder="Ex: Odeen, Invicta"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Equipamentos Protegidos (selecione um ou mais)</Label>
                  <div className="flex flex-wrap gap-2">
                    {EQUIPAMENTOS_PROTEGIDOS_OPCOES.map((eq) => {
                      const selected = equipamentosProtegidosSel.includes(eq);
                      return (
                        <button
                          key={eq}
                          type="button"
                          onClick={() => toggleEquipamentoProtegido(eq)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                            selected
                              ? "border-blue-500 bg-blue-600 text-white shadow-xs"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          )}
                        >
                          {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {eq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="site-valor-equipamentos">
                    Valor dos Equipamentos
                  </Label>
                  <Input
                    id="site-valor-equipamentos"
                    value={valorEquipamentos}
                    onChange={(e) =>
                      setValorEquipamentos(
                        formatValorEquipamentosInput(e.target.value)
                      )
                    }
                    placeholder="R$0,00"
                    inputMode="numeric"
                    className="font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="site-sci2-kit">SCI2 Kit</Label>
                    <Input
                      id="site-sci2-kit"
                      value={sci2Kit}
                      onChange={(e) => setSci2Kit(e.target.value)}
                      placeholder="Nome/código do kit instalado"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-sci2-uid">SCI2 UID</Label>
                    <Input
                      id="site-sci2-uid"
                      value={sci2Uid}
                      onChange={(e) => setSci2Uid(e.target.value)}
                      placeholder="UID do kit SCI2"
                    />
                  </div>
                </div>
              </div>

              {/* Endereço e Coordenadas */}
              <div className="space-y-4 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  Endereço &amp; Coordenadas (GeoPoint)
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-8 space-y-1.5">
                    <Label htmlFor="site-endereco">Endereço Extenso</Label>
                    <Input
                      id="site-endereco"
                      value={enderecoExtenso}
                      onChange={(e) => setEnderecoExtenso(e.target.value)}
                      placeholder="Rua, número, bairro, cidade..."
                    />
                  </div>

                  <div className="sm:col-span-4 space-y-1.5">
                    <Label>UF</Label>
                    <SearchableSelect
                      value={enderecoUf}
                      onValueChange={setEnderecoUf}
                      options={ufSelectOptions}
                      placeholder="UF"
                      searchPlaceholder="Buscar UF..."
                      emptyMessage="Nenhuma UF."
                      allowClear
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="site-lat">
                      Latitude (ou cole &quot;lat, lng&quot;)
                    </Label>
                    <Input
                      id="site-lat"
                      value={latitude}
                      onChange={(e) => handlePasteCoords(e.target.value)}
                      placeholder="Ex: -23.550520"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="site-lng">Longitude</Label>
                    <Input
                      id="site-lng"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      placeholder="Ex: -46.633308"
                    />
                  </div>
                </div>
              </div>

              {/* Infraestrutura */}
              <div className="space-y-3 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" />
                  Infraestrutura
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {INFRA_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const checked = Boolean(infraestrutura[item.key]);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setInfraestrutura((prev) => ({
                            ...prev,
                            [item.key]: !prev[item.key],
                          }))
                        }
                        className={cn(
                          "flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer",
                          checked
                            ? "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                            : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </span>
                        {checked ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-zinc-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dispositivos Vinculados */}
              <div className="space-y-3 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" />
                  Dispositivos Vinculados
                </h3>

                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-3 bg-zinc-50/50 dark:bg-zinc-900/40">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-5">
                      <Input
                        value={novoDispNome}
                        onChange={(e) => setNovoDispNome(e.target.value)}
                        placeholder="Nome do dispositivo"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        value={novoDispTipo}
                        onChange={(e) => setNovoDispTipo(e.target.value)}
                        placeholder="Tipo"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        type="number"
                        min={0}
                        value={novoDispQtd}
                        onChange={(e) => setNovoDispQtd(e.target.value)}
                        placeholder="Qtd"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddDispositivo}
                        className="w-full h-8 text-xs bg-blue-600 text-white hover:bg-blue-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </div>
                  </div>
                </div>

                {Object.keys(dispositivos).length > 0 && (
                  <div className="space-y-2">
                    {Object.entries(dispositivos).map(([key, disp]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {key}
                          </p>
                          <p className="text-zinc-500 dark:text-zinc-400">
                            Tipo: {disp?.tipo || "—"} &bull; Qtd:{" "}
                            {disp?.quantidade ?? 1}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleDispositivoAtivo(key)}
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[11px] font-semibold cursor-pointer",
                              disp?.ativo !== false
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
                            )}
                          >
                            {disp?.ativo !== false ? "Ativo" : "Inativo"}
                          </button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => handleRemoveDispositivo(key)}
                            className="text-red-500 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
                {sheetMode === "edit" ? "Salvar Alterações" : "Cadastrar Site"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
