"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  UserCheck,
  UserPlus,
  Users,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Ban,
  CheckCircle2,
  Phone,
  Wallet,
  MapPin,
  Globe,
  Building2,
  Navigation,
  FileText,
  ExternalLink,
  Copy,
  X,
  ChevronRight,
  ChevronLeft,
  Database,
  Truck,
  ArrowDownToLine,
  ShieldCheck,
  Star,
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
import { formatRatingMedia } from "@/lib/agente-rating";
import { RatingStarsDisplay } from "@/components/rating/rating-stars";
import { AgentRadarChart } from "@/components/rating/agent-radar-chart";

const STATUS_TABS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "desabilitados", label: "Desabilitados" },
];

const SCI2_FILTER_TABS = [
  { id: "todos", label: "Todos" },
  { id: "ativos", label: "Ativos" },
  { id: "inativos", label: "Inativos" },
  { id: "guincho", label: "Guincho" },
  { id: "agentes", label: "Agentes" },
];

const SCI2_PAGE_SIZE = 50;

const EMPTY_CEP_LOCKS = {
  cidade: false,
  uf: false,
  pais: false,
  localizacao: false,
};

function getSci2CoordKey(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return "";
  return `${lat.toFixed(6)},${lng.toFixed(6)}`;
}

function formatTelefoneDisplay(telefone) {
  const digits = String(telefone ?? "").replace(/\D/g, "");
  if (!digits) return "—";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return digits;
}

function formatTelefoneInput(value) {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 15);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return digits;
}

function formatCepInput(value) {
  const digits = String(value ?? "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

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
  if (!nome || typeof nome !== "string") return "AG";
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getMapsUrl(localizacao) {
  if (
    !localizacao ||
    typeof localizacao.latitude !== "number" ||
    typeof localizacao.longitude !== "number"
  ) {
    return null;
  }
  return `https://www.google.com/maps?q=${localizacao.latitude},${localizacao.longitude}`;
}

export default function RecrutamentoAgentesPage() {
  const { apiFetch } = useApiAuth();

  const [agentes, setAgentes] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");

  // Aba de origem dos dados: "aesir" (Firestore agentes_campo) | "sci2" (API externa SCI2)
  const [activeTab, setActiveTab] = useState("aesir");
  const [sci2Agentes, setSci2Agentes] = useState([]);
  const [sci2Loaded, setSci2Loaded] = useState(false);
  const [loadingSci2, setLoadingSci2] = useState(false);
  const [sci2SearchQuery, setSci2SearchQuery] = useState("");
  const [sci2Filter, setSci2Filter] = useState("todos");
  const [sci2Page, setSci2Page] = useState(1);
  const [sci2LocalidadesCache, setSci2LocalidadesCache] = useState({});
  const [buscandoLocalidadeSci2, setBuscandoLocalidadeSci2] = useState(false);

  // Permissões explícitas do usuário
  const podeCadastrar = Boolean(minhasPermissoes?.cadastrar_agentes_campo);
  const podeEditar = Boolean(minhasPermissoes?.editar_agentes_campo);

  // Estado da Sheet do Framer Motion: "create" | "view" | "edit" | "sci2-view"
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("view");
  const [selectedAgente, setSelectedAgente] = useState(null);
  const [selectedSci2Agente, setSelectedSci2Agente] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [nomeGrupo, setNomeGrupo] = useState("");
  const [telefone, setTelefone] = useState("");
  const [chavePix, setChavePix] = useState("");
  const [cep, setCep] = useState("");
  const [cepInfo, setCepInfo] = useState(null);
  const [cepAutoFilled, setCepAutoFilled] = useState(EMPTY_CEP_LOCKS);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [pais, setPais] = useState("Brasil");
  const [observacoes, setObservacoes] = useState("");
  const [sci2Id, setSci2Id] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const cepRequestRef = useRef(0);
  const sci2LocRequestRef = useRef(0);
  const sci2CacheRef = useRef({});

  const resetForm = useCallback((agente = null) => {
    cepRequestRef.current += 1;
    setCep("");
    setCepInfo(null);
    setCepAutoFilled(EMPTY_CEP_LOCKS);
    setBuscandoCep(false);

    if (!agente) {
      setNome("");
      setNomeGrupo("");
      setTelefone("");
      setChavePix("");
      setLatitude("");
      setLongitude("");
      setCidade("");
      setUf("");
      setPais("Brasil");
      setObservacoes("");
      setSci2Id(null);
      return;
    }

    setNome(agente.nome || "");
    setNomeGrupo(agente.nomeGrupo || "");
    setTelefone(agente.telefone ? formatTelefoneInput(agente.telefone) : "");
    setChavePix(agente.chavePix || "");
    setLatitude(
      agente.localizacao && typeof agente.localizacao.latitude === "number"
        ? String(agente.localizacao.latitude)
        : ""
    );
    setLongitude(
      agente.localizacao && typeof agente.localizacao.longitude === "number"
        ? String(agente.localizacao.longitude)
        : ""
    );
    setCidade(agente.cidade || "");
    setUf(agente.uf || "");
    setPais(agente.pais || "Brasil");
    setObservacoes(agente.observacoes || "");
    setSci2Id(agente.sci2Id ?? null);
  }, []);

  const fetchAgentes = useCallback(async () => {
    const response = await apiFetch("/api/recrutamento/agentes", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || "Não foi possível consultar os agentes.");
    }
    return data;
  }, [apiFetch]);

  const fetchAgentesSci2 = useCallback(async () => {
    const response = await apiFetch("/api/recrutamento/agentes/sci2", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(
        data?.error || "Não foi possível consultar a base de agentes do SCI2."
      );
    }
    return data;
  }, [apiFetch]);

  const carregarAgentesSci2 = useCallback(async () => {
    setLoadingSci2(true);
    try {
      const data = await fetchAgentesSci2();
      setSci2Agentes(Array.isArray(data.agentes) ? data.agentes : []);
      setSci2Loaded(true);
    } catch (err) {
      toast.error("Erro ao carregar base SCI2", {
        description: err?.message || "Falha ao consultar a API SCI2.",
      });
    } finally {
      setLoadingSci2(false);
    }
  }, [fetchAgentesSci2]);

  useEffect(() => {
    let cancelado = false;

    fetchAgentes()
      .then((data) => {
        if (cancelado) return;
        setAgentes(Array.isArray(data.agentes) ? data.agentes : []);
        if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
          setMinhasPermissoes(data.minhasPermissoes);
        }
      })
      .catch((err) => {
        if (!cancelado) {
          toast.error("Erro ao carregar agentes", {
            description: err?.message || "Falha ao consultar agentes de campo.",
          });
        }
      })
      .finally(() => {
        if (!cancelado) setLoadingList(false);
      });

    return () => {
      cancelado = true;
    };
  }, [fetchAgentes]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (activeTab === "sci2") {
        const data = await fetchAgentesSci2();
        setSci2Agentes(Array.isArray(data.agentes) ? data.agentes : []);
        setSci2Loaded(true);
      } else {
        const data = await fetchAgentes();
        setAgentes(Array.isArray(data.agentes) ? data.agentes : []);
        if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
          setMinhasPermissoes(data.minhasPermissoes);
        }
      }
    } catch (err) {
      toast.error("Erro ao atualizar lista", {
        description: err?.message || "Falha de comunicação com o servidor.",
      });
    } finally {
      setRefreshing(false);
    }
  }, [activeTab, fetchAgentes, fetchAgentesSci2]);

  const handleSwitchTab = (tabId) => {
    setActiveTab(tabId);
    if (tabId === "sci2" && !sci2Loaded && !loadingSci2) {
      carregarAgentesSci2();
    }
  };

  const contadores = useMemo(() => {
    let ativos = 0;
    let desabilitados = 0;
    for (const ag of agentes) {
      if (ag.ativo === false) {
        desabilitados += 1;
      } else {
        ativos += 1;
      }
    }
    return {
      todos: agentes.length,
      ativos,
      desabilitados,
    };
  }, [agentes]);

  const agentesFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    const termoDigits = termo.replace(/\D/g, "");

    return agentes.filter((ag) => {
      if (statusFilter === "ativos" && ag.ativo === false) return false;
      if (statusFilter === "desabilitados" && ag.ativo !== false) return false;
      if (!termo) return true;

      return (
        ag.nome?.toLowerCase().includes(termo) ||
        ag.nomeGrupo?.toLowerCase().includes(termo) ||
        ag.cidade?.toLowerCase().includes(termo) ||
        ag.uf?.toLowerCase().includes(termo) ||
        ag.pais?.toLowerCase().includes(termo) ||
        ag.chavePix?.toLowerCase().includes(termo) ||
        ag.observacoes?.toLowerCase().includes(termo) ||
        String(ag.sci2Id ?? "").toLowerCase().includes(termo) ||
        (termoDigits && String(ag.telefone || "").includes(termoDigits))
      );
    });
  }, [agentes, searchQuery, statusFilter]);

  const sci2Contadores = useMemo(() => {
    let ativos = 0;
    let inativos = 0;
    let guincho = 0;
    let agentesCount = 0;

    for (const item of sci2Agentes) {
      if (item.usuAtivo) ativos += 1;
      else inativos += 1;
      if (item.usuGuincho) guincho += 1;
      if (item.usuAgente) agentesCount += 1;
    }

    return {
      todos: sci2Agentes.length,
      ativos,
      inativos,
      guincho,
      agentes: agentesCount,
    };
  }, [sci2Agentes]);

  const sci2Filtrados = useMemo(() => {
    const termo = sci2SearchQuery.toLowerCase().trim();

    return sci2Agentes.filter((item) => {
      if (sci2Filter === "ativos" && !item.usuAtivo) return false;
      if (sci2Filter === "inativos" && item.usuAtivo) return false;
      if (sci2Filter === "guincho" && !item.usuGuincho) return false;
      if (sci2Filter === "agentes" && !item.usuAgente) return false;
      if (!termo) return true;

      const coordKey = getSci2CoordKey(item.parLat, item.parLng);
      const cachedLoc = coordKey ? sci2LocalidadesCache[coordKey]?.resultado : null;

      return (
        item.label?.toLowerCase().includes(termo) ||
        String(item.value ?? "").toLowerCase().includes(termo) ||
        cachedLoc?.cidade?.toLowerCase().includes(termo) ||
        cachedLoc?.uf?.toLowerCase().includes(termo)
      );
    });
  }, [sci2Agentes, sci2SearchQuery, sci2Filter, sci2LocalidadesCache]);

  const totalSci2Pages = Math.max(
    1,
    Math.ceil(sci2Filtrados.length / SCI2_PAGE_SIZE)
  );
  const currentSci2Page = Math.min(sci2Page, totalSci2Pages);
  const sci2Paginados = useMemo(() => {
    const start = (currentSci2Page - 1) * SCI2_PAGE_SIZE;
    return sci2Filtrados.slice(start, start + SCI2_PAGE_SIZE);
  }, [sci2Filtrados, currentSci2Page]);

  const handleOpenCreateSheet = () => {
    if (!podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_agentes_campo' habilitada.",
      });
      return;
    }
    setSelectedAgente(null);
    setSelectedSci2Agente(null);
    resetForm(null);
    setSheetMode("create");
    setSheetOpen(true);
  };

  const handleOpenViewSheet = (agente) => {
    setSelectedAgente(agente);
    setSelectedSci2Agente(null);
    resetForm(agente);
    setSheetMode("view");
    setSheetOpen(true);
  };

  const handleOpenSci2Sheet = useCallback(
    async (sci2Agente) => {
      const requestId = ++sci2LocRequestRef.current;
      setSelectedAgente(null);
      setSelectedSci2Agente(sci2Agente);
      setSheetMode("sci2-view");
      setSheetOpen(true);

      const coordKey = getSci2CoordKey(sci2Agente.parLat, sci2Agente.parLng);
      if (!coordKey) {
        setBuscandoLocalidadeSci2(false);
        return;
      }

      if (sci2CacheRef.current[coordKey]) {
        setBuscandoLocalidadeSci2(false);
        return;
      }

      setBuscandoLocalidadeSci2(true);
      try {
        const params = new URLSearchParams({
          lat: String(sci2Agente.parLat),
          lng: String(sci2Agente.parLng),
        });
        const response = await apiFetch(
          `/api/localizacao/coordenadas?${params.toString()}`,
          {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          const entry = {
            resultado: null,
            error: data?.error || "Não foi possível consultar a localidade.",
          };
          sci2CacheRef.current[coordKey] = entry;
          setSci2LocalidadesCache((prev) => ({ ...prev, [coordKey]: entry }));
          return;
        }

        const entry = {
          resultado: data?.resultado || null,
          error: null,
        };
        sci2CacheRef.current[coordKey] = entry;
        setSci2LocalidadesCache((prev) => ({ ...prev, [coordKey]: entry }));
      } catch {
        if (requestId === sci2LocRequestRef.current) {
          toast.error("Falha ao buscar cidade", {
            description:
              "Não foi possível consultar a cidade pelas coordenadas do agente.",
          });
        }
      } finally {
        if (requestId === sci2LocRequestRef.current) {
          setBuscandoLocalidadeSci2(false);
        }
      }
    },
    [apiFetch]
  );

  const handleImportSci2Agent = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_agentes_campo' habilitada.",
      });
      return;
    }
    if (!selectedSci2Agente) return;

    const coordKey = getSci2CoordKey(
      selectedSci2Agente.parLat,
      selectedSci2Agente.parLng
    );
    const resolvedLoc = coordKey
      ? sci2LocalidadesCache[coordKey]?.resultado || null
      : null;

    resetForm(null);
    setSci2Id(selectedSci2Agente.value ?? null);
    setNome(selectedSci2Agente.label || "");
    setLatitude(
      selectedSci2Agente.parLat !== null ? String(selectedSci2Agente.parLat) : ""
    );
    setLongitude(
      selectedSci2Agente.parLng !== null ? String(selectedSci2Agente.parLng) : ""
    );
    setCidade(resolvedLoc?.cidade || "");
    setUf(resolvedLoc?.uf || "");
    setPais(resolvedLoc?.pais || "Brasil");
    setObservacoes(
      [
        selectedSci2Agente.value !== null &&
        selectedSci2Agente.value !== undefined
          ? `Importado do SCI2 (ID: ${selectedSci2Agente.value})`
          : "Importado do SCI2",
        selectedSci2Agente.usuGuincho ? "Guincho" : null,
      ]
        .filter(Boolean)
        .join(" • ")
    );

    setSelectedAgente(null);
    setSheetMode("create");
    toast.info("Dados preenchidos do SCI2", {
      description: "Complete o telefone e os demais dados para salvar o agente.",
    });
  };

  const handleEnterEditMode = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_agentes_campo' habilitada.",
      });
      return;
    }
    if (!selectedAgente) return;
    resetForm(selectedAgente);
    setSheetMode("edit");
  };

  const handleBuscarCep = useCallback(
    async (cepOverride) => {
      const digits = String(cepOverride ?? cep).replace(/\D/g, "");
      if (digits.length !== 8) {
        toast.warning("CEP incompleto", {
          description: "Digite os 8 dígitos do CEP para realizar a busca.",
        });
        return;
      }

      const requestId = ++cepRequestRef.current;
      setBuscandoCep(true);

      try {
        const response = await apiFetch(`/api/localizacao/cep/${digits}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (requestId !== cepRequestRef.current) return;

        if (!response.ok) {
          setCepInfo(null);
          setCepAutoFilled(EMPTY_CEP_LOCKS);
          toast.error(data?.title || "Erro ao buscar CEP", {
            description:
              data?.error || "Não foi possível localizar o CEP informado.",
          });
          return;
        }

        const cityVal = typeof data.city === "string" ? data.city.trim() : "";
        const stateVal =
          typeof data.state === "string" ? data.state.trim().toUpperCase() : "";
        const hasCity = Boolean(cityVal);
        const hasUf = Boolean(stateVal);
        const hasPais = hasCity || hasUf;

        if (hasCity) {
          setCidade(cityVal);
        } else if (cepAutoFilled.cidade) {
          setCidade("");
        }

        if (hasUf) {
          setUf(stateVal);
        } else if (cepAutoFilled.uf) {
          setUf("");
        }

        if (hasPais) {
          setPais("Brasil");
        } else if (cepAutoFilled.pais) {
          setPais("");
        }

        const latRaw = data.location?.coordinates?.latitude;
        const lngRaw = data.location?.coordinates?.longitude;
        const latStr =
          latRaw !== undefined && latRaw !== null ? String(latRaw).trim() : "";
        const lngStr =
          lngRaw !== undefined && lngRaw !== null ? String(lngRaw).trim() : "";
        const latNum = Number(latStr.replace(",", "."));
        const lngNum = Number(lngStr.replace(",", "."));
        const hasCoords = Boolean(
          latStr &&
            lngStr &&
            Number.isFinite(latNum) &&
            Number.isFinite(lngNum)
        );

        if (hasCoords) {
          setLatitude(latStr);
          setLongitude(lngStr);
        } else if (cepAutoFilled.localizacao) {
          setLatitude("");
          setLongitude("");
        }

        setCepAutoFilled({
          cidade: hasCity,
          uf: hasUf,
          pais: hasPais,
          localizacao: hasCoords,
        });

        setCepInfo({
          cep: data.cep || digits,
          street: data.street || "",
          neighborhood: data.neighborhood || "",
          city: cityVal,
          state: stateVal,
          ibgeCity: data.ibge?.city || "",
          hasCoords,
        });

        if (hasCoords) {
          toast.success("CEP localizado", {
            description: `${cityVal} - ${stateVal} e coordenadas preenchidas automaticamente.`,
          });
        } else {
          toast.info("CEP localizado sem coordenadas", {
            description:
              "Cidade e UF foram preenchidas; informe a localização manualmente.",
          });
        }
      } catch {
        if (requestId !== cepRequestRef.current) return;
        setCepInfo(null);
        setCepAutoFilled(EMPTY_CEP_LOCKS);
        toast.error("Falha na consulta de CEP", {
          description: "Não foi possível conectar ao serviço de CEP.",
        });
      } finally {
        if (requestId === cepRequestRef.current) {
          setBuscandoCep(false);
        }
      }
    },
    [apiFetch, cep, cepAutoFilled]
  );

  const handleCepChange = (e) => {
    const formatted = formatCepInput(e.target.value);
    setCep(formatted);
    const digits = formatted.replace(/\D/g, "");
    if (digits.length === 8) {
      handleBuscarCep(digits);
    } else {
      cepRequestRef.current += 1;
      setBuscandoCep(false);
      if (cepInfo) setCepInfo(null);
      setCepAutoFilled(EMPTY_CEP_LOCKS);
    }
  };

  const handleLimparCep = () => {
    cepRequestRef.current += 1;
    setBuscandoCep(false);
    setCep("");
    setCepInfo(null);
    setCepAutoFilled(EMPTY_CEP_LOCKS);
  };

  const handleLatitudeChange = (e) => {
    const val = e.target.value;
    // Permite colar "latitude, longitude" de mapas diretamente no campo Latitude
    if (val.includes(",")) {
      const parts = val.split(",").map((p) => p.trim());
      if (parts.length === 2 && parts[0] && parts[1]) {
        const latNum = Number(parts[0]);
        const lngNum = Number(parts[1]);
        if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
          setLatitude(parts[0]);
          setLongitude(parts[1]);
          return;
        }
      }
    }
    setLatitude(val);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();

    if (buscandoCep) {
      toast.info("Consultando CEP", {
        description: "Aguarde a conclusão da busca de CEP antes de salvar.",
      });
      return;
    }

    if (sheetMode === "create" && !podeCadastrar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'cadastrar_agentes_campo' habilitada.",
      });
      return;
    }

    if (sheetMode === "edit" && !podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_agentes_campo' habilitada.",
      });
      return;
    }

    const telefoneDigits = telefone.replace(/\D/g, "");
    if (!telefoneDigits || telefoneDigits.length < 8 || telefoneDigits.length > 15) {
      toast.error("Telefone inválido", {
        description: "Informe um telefone válido com DDD (8 a 15 dígitos).",
      });
      return;
    }

    const latTrim = latitude.trim();
    const lngTrim = longitude.trim();
    if ((latTrim && !lngTrim) || (!latTrim && lngTrim)) {
      toast.error("Localização incompleta", {
        description:
          "Preencha tanto a latitude quanto a longitude, ou deixe ambas vazias.",
      });
      return;
    }

    const payload = {
      nome: nome.trim(),
      nomeGrupo: nomeGrupo.trim(),
      telefone: Number.parseInt(telefoneDigits, 10),
      chavePix: chavePix.trim(),
      localizacao:
        latTrim && lngTrim
          ? {
              latitude: Number(latTrim.replace(",", ".")),
              longitude: Number(lngTrim.replace(",", ".")),
            }
          : null,
      cidade: cidade.trim(),
      uf: uf.trim().toUpperCase(),
      pais: pais.trim() || "Brasil",
      observacoes: observacoes.trim(),
      ...(sci2Id !== null && sci2Id !== undefined && sci2Id !== ""
        ? { sci2Id }
        : {}),
    };

    setSubmitting(true);
    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/recrutamento/agentes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data?.title || "Erro ao cadastrar agente",
            {
              description: data?.error || "Verifique os dados informados.",
            }
          );
          return;
        }

        setAgentes((prev) =>
          [...prev, data.agente].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        toast.success("Agente cadastrado com sucesso", {
          description: `${data.agente.nome} foi adicionado à base de agentes de campo.`,
        });
        setSelectedSci2Agente(null);
        setSci2Id(null);
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedAgente) {
        const response = await apiFetch("/api/recrutamento/agentes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedAgente.id,
            ...payload,
          }),
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error(
            response.status === 403
              ? "Ação bloqueada pelo servidor"
              : data?.title || "Erro ao atualizar agente",
            {
              description: data?.error || "Não foi possível salvar as alterações.",
            }
          );
          return;
        }

        const updatedAgente = data.agente;
        setAgentes((prev) =>
          prev
            .map((item) =>
              item.id === selectedAgente.id ? updatedAgente : item
            )
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );
        setSelectedAgente(updatedAgente);
        resetForm(updatedAgente);
        setSheetMode("view");

        toast.success("Agente atualizado", {
          description: `Os dados de ${updatedAgente.nome} foram salvos.`,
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

  const handleToggleAtivo = async () => {
    if (!selectedAgente) return;
    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_agentes_campo' habilitada.",
      });
      return;
    }

    const nextAtivo = selectedAgente.ativo === false;
    setTogglingStatus(true);

    try {
      const response = await apiFetch("/api/recrutamento/agentes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedAgente.id,
          ativo: nextAtivo,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao alterar status",
          {
            description:
              data?.error || "Não foi possível alterar o status do agente.",
          }
        );
        return;
      }

      const updatedAgente = data.agente;
      setAgentes((prev) =>
        prev.map((item) =>
          item.id === selectedAgente.id ? updatedAgente : item
        )
      );
      setSelectedAgente(updatedAgente);

      if (nextAtivo) {
        toast.success("Agente reabilitado", {
          description: `${updatedAgente.nome} voltou a ficar ativo no sistema.`,
        });
      } else {
        toast.warning("Agente desabilitado", {
          description: `${updatedAgente.nome} foi marcado como desabilitado.`,
        });
      }
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível atualizar o status do agente.",
      });
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleCopyText = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copiado`, {
        description: String(value),
      });
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  };

  const selectedMapsUrl = getMapsUrl(selectedAgente?.localizacao);
  const selectedSci2CoordKey = selectedSci2Agente
    ? getSci2CoordKey(selectedSci2Agente.parLat, selectedSci2Agente.parLng)
    : "";
  const selectedSci2LocalidadeEntry = selectedSci2CoordKey
    ? sci2LocalidadesCache[selectedSci2CoordKey] || null
    : null;
  const selectedSci2Localidade = selectedSci2LocalidadeEntry?.resultado || null;
  const selectedSci2MapsUrl =
    selectedSci2Agente &&
    selectedSci2Agente.parLat !== null &&
    selectedSci2Agente.parLng !== null
      ? getMapsUrl({
          latitude: selectedSci2Agente.parLat,
          longitude: selectedSci2Agente.parLng,
        })
      : null;

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="agentes-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Recrutamento</span>
            <span>&bull;</span>
            <span>Agentes</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <UserCheck className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Agentes de Campo
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Consulte, cadastre e gerencie os agentes de campo, dados de contato, chave PIX e geolocalização.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loadingList || loadingSci2 || refreshing}
          >
            <RefreshCw
              className={cn(
                "h-4 w-4",
                (loadingList || loadingSci2 || refreshing) && "animate-spin"
              )}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="agentes-novo"
            disabled={!podeCadastrar}
            onClick={handleOpenCreateSheet}
            title={
              !podeCadastrar
                ? "Sem permissão para cadastrar agentes (cadastrar_agentes_campo = true)"
                : "Cadastrar novo agente"
            }
            className={cn(
              !podeCadastrar &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <UserPlus className="h-4 w-4" />
            Cadastrar Agente
          </Button>
        </div>
      </motion.div>

      {/* Navegação de Abas (Fonte de Dados) */}
      <div
        data-tour="agentes-abas"
        className="flex border-b border-zinc-200 dark:border-zinc-800 gap-6"
      >
        <button
          type="button"
          onClick={() => handleSwitchTab("aesir")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "aesir"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <UserCheck className="h-4 w-4" />
          Agentes Cadastrados
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {agentes.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchTab("sci2")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "sci2"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <Database className="h-4 w-4" />
          Base SCI2
          {sci2Loaded && (
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {sci2Agentes.length}
            </span>
          )}
        </button>
      </div>

      {/* Tabela Principal (alterna conforme a aba selecionada) */}
      {activeTab === "aesir" ? (
        <motion.div
          key="tab-aesir"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader
              data-tour="agentes-filtros"
              className="pb-4 space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:w-96">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por nome, grupo, cidade, UF, PIX ou telefone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {STATUS_TABS.map((tab) => {
                    const active = statusFilter === tab.id;
                    const count = contadores[tab.id];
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
              </div>
            </CardHeader>

            <CardContent
              data-tour="agentes-lista"
              className="pt-0"
            >
              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">
                    Carregando agentes cadastrados...
                  </span>
                </div>
              ) : agentesFiltrados.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <UserCheck className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    {agentes.length === 0
                      ? "Nenhum agente cadastrado"
                      : "Nenhum agente encontrado para o filtro aplicado"}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {agentes.length === 0
                      ? 'Clique em "Cadastrar Agente" para adicionar o primeiro registro.'
                      : "Tente ajustar o termo de busca ou o filtro de status."}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                      <TableRow>
                        <TableHead>Agente</TableHead>
                        <TableHead>Grupo</TableHead>
                        <TableHead>Telefone</TableHead>
                        <TableHead>Localidade</TableHead>
                        <TableHead>Chave PIX</TableHead>
                        <TableHead>Rating</TableHead>
                        <TableHead className="w-32">Status</TableHead>
                        <TableHead className="w-10 text-right" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {agentesFiltrados.map((ag) => {
                        const isDisabled = ag.ativo === false;
                        const hasGeo = Boolean(
                          ag.localizacao &&
                            typeof ag.localizacao.latitude === "number" &&
                            typeof ag.localizacao.longitude === "number"
                        );
                        const localidadeTexto = [ag.cidade, ag.uf]
                          .filter(Boolean)
                          .join(" / ");

                        return (
                          <TableRow
                            key={ag.id}
                            onClick={() => handleOpenViewSheet(ag)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleOpenViewSheet(ag);
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            aria-label={`Abrir detalhes de ${ag.nome}`}
                            className={cn(
                              "group cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 dark:focus-visible:bg-zinc-900/70",
                              isDisabled &&
                                "opacity-65 bg-zinc-50/50 dark:bg-zinc-900/30"
                            )}
                          >
                            <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                              <div className="flex items-center gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                  {getInitials(ag.nome)}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                                    {ag.nome}
                                  </p>
                                  {ag.observacoes && (
                                    <p className="truncate max-w-xs text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {ag.observacoes}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-zinc-700 dark:text-zinc-300">
                              {ag.nomeGrupo ? (
                                <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                  <Users className="h-3 w-3 text-zinc-400" />
                                  {ag.nomeGrupo}
                                </span>
                              ) : (
                                <span className="text-xs text-zinc-400 dark:text-zinc-500">
                                  —
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {formatTelefoneDisplay(ag.telefone)}
                            </TableCell>

                            <TableCell className="text-xs">
                              <div className="space-y-0.5">
                                <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                  {localidadeTexto || "Não informada"}
                                </p>
                                <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                                  <span>{ag.pais || "—"}</span>
                                  {hasGeo && (
                                    <span
                                      title={`GeoPoint: ${ag.localizacao.latitude}, ${ag.localizacao.longitude}`}
                                      className="inline-flex items-center gap-0.5 rounded bg-zinc-100 px-1.5 py-0.2 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                                    >
                                      <MapPin className="h-2.5 w-2.5" />
                                      GPS
                                    </span>
                                  )}
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-xs text-zinc-700 dark:text-zinc-300 max-w-44 truncate">
                              {ag.chavePix || (
                                <span className="text-zinc-400 dark:text-zinc-500">
                                  —
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <RatingStarsDisplay
                                estrelas={ag.rating?.estrelas}
                                media={ag.rating?.media}
                                quantidade={ag.rating?.quantidade}
                                size="xs"
                                compactCount
                              />
                            </TableCell>

                            <TableCell>
                              {isDisabled ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-400">
                                  <Ban className="h-3 w-3" />
                                  Desabilitado
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Ativo
                                </span>
                              )}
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
      ) : (
        <motion.div
          key="tab-sci2"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader
              data-tour="agentes-sci2-filtros"
              className="pb-4 space-y-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:w-96">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar na base SCI2 por nome, código ou cidade..."
                    value={sci2SearchQuery}
                    onChange={(e) => {
                      setSci2SearchQuery(e.target.value);
                      setSci2Page(1);
                    }}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {SCI2_FILTER_TABS.map((tab) => {
                    const active = sci2Filter === tab.id;
                    const count = sci2Contadores[tab.id];
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setSci2Filter(tab.id);
                          setSci2Page(1);
                        }}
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
              </div>
            </CardHeader>

            <CardContent
              data-tour="agentes-sci2-lista"
              className="pt-0 space-y-4"
            >
              {loadingSci2 ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">
                    Consultando agentes na base SCI2...
                  </span>
                </div>
              ) : sci2Filtrados.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <Database className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    {sci2Agentes.length === 0
                      ? "Nenhum agente retornado pela base SCI2"
                      : "Nenhum agente encontrado para o filtro aplicado"}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    {sci2Agentes.length === 0
                      ? 'Clique em "Atualizar" para tentar consultar novamente.'
                      : "Tente ajustar a busca ou o filtro selecionado."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                    <Table>
                      <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                        <TableRow>
                          <TableHead>Agente (SCI2)</TableHead>
                          <TableHead>Classificação</TableHead>
                          <TableHead>Localidade</TableHead>
                          <TableHead>Coordenadas</TableHead>
                          <TableHead className="w-32">Status</TableHead>
                          <TableHead className="w-10 text-right" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sci2Paginados.map((ag) => {
                          const coordKey = getSci2CoordKey(ag.parLat, ag.parLng);
                          const cachedLoc = coordKey
                            ? sci2LocalidadesCache[coordKey]?.resultado
                            : null;

                          return (
                            <TableRow
                              key={ag.id}
                              onClick={() => handleOpenSci2Sheet(ag)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleOpenSci2Sheet(ag);
                                }
                              }}
                              tabIndex={0}
                              role="button"
                              aria-label={`Abrir detalhes SCI2 de ${ag.label}`}
                              className={cn(
                                "group cursor-pointer focus-visible:outline-none focus-visible:bg-zinc-100 dark:focus-visible:bg-zinc-900/70",
                                !ag.usuAtivo &&
                                  "opacity-65 bg-zinc-50/50 dark:bg-zinc-900/30"
                              )}
                            >
                              <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                    {getInitials(ag.label)}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                                      {ag.label || "Sem identificação"}
                                    </p>
                                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                      ID SCI2: {ag.value ?? "—"}
                                    </p>
                                  </div>
                                </div>
                              </TableCell>

                              <TableCell>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {ag.usuGuincho ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                      <Truck className="h-3 w-3" />
                                      Guincho
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                      Não é guincho
                                    </span>
                                  )}

                                  {ag.usuAgente && (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                      <ShieldCheck className="h-3 w-3" />
                                      Agente
                                    </span>
                                  )}
                                </div>
                              </TableCell>

                              <TableCell className="text-xs">
                                {cachedLoc ? (
                                  <div className="space-y-0.5">
                                    <p className="font-medium text-zinc-800 dark:text-zinc-200">
                                      {[cachedLoc.cidade, cachedLoc.uf]
                                        .filter(Boolean)
                                        .join(" / ") || "Não localizada"}
                                    </p>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      {cachedLoc.pais || "Brasil"}
                                    </p>
                                  </div>
                                ) : coordKey ? (
                                  <span className="text-[11px] italic text-zinc-500 dark:text-zinc-400">
                                    Clique para consultar cidade
                                  </span>
                                ) : (
                                  <span className="text-[11px] italic text-zinc-400 dark:text-zinc-500">
                                    Sem coordenadas
                                  </span>
                                )}
                              </TableCell>

                              <TableCell className="font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                                {coordKey ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-2 py-0.5 text-[11px] dark:bg-zinc-900">
                                    <MapPin className="h-3 w-3 text-zinc-400" />
                                    {ag.parLat.toFixed(4)}, {ag.parLng.toFixed(4)}
                                  </span>
                                ) : (
                                  <span className="text-zinc-400 dark:text-zinc-500">
                                    —
                                  </span>
                                )}
                              </TableCell>

                              <TableCell>
                                {ag.usuAtivo ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Ativo
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:text-red-400">
                                    <Ban className="h-3 w-3" />
                                    Inativo
                                  </span>
                                )}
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

                  {totalSci2Pages > 1 && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>
                        Exibindo{" "}
                        <strong>
                          {(currentSci2Page - 1) * SCI2_PAGE_SIZE + 1}
                        </strong>
                        –
                        <strong>
                          {Math.min(
                            currentSci2Page * SCI2_PAGE_SIZE,
                            sci2Filtrados.length
                          )}
                        </strong>{" "}
                        de <strong>{sci2Filtrados.length}</strong> registros
                      </span>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={currentSci2Page <= 1}
                          onClick={() =>
                            setSci2Page((prev) => Math.max(1, prev - 1))
                          }
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Anterior
                        </Button>
                        <span className="px-2 font-medium text-zinc-700 dark:text-zinc-300">
                          Página {currentSci2Page} de {totalSci2Pages}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={currentSci2Page >= totalSci2Pages}
                          onClick={() =>
                            setSci2Page((prev) =>
                              Math.min(totalSci2Pages, prev + 1)
                            )
                          }
                        >
                          Próxima
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Sheet Framer Motion (Detalhes, Criação, Edição e Visualização SCI2) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  {sheetMode === "sci2-view" ? (
                    <Database className="h-3.5 w-3.5" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                  {sheetMode === "create"
                    ? "Novo Agente de Campo"
                    : sheetMode === "edit"
                    ? "Edição de Agente"
                    : sheetMode === "sci2-view"
                    ? "Agente SCI2"
                    : "Detalhes do Agente"}
                </span>

                {sheetMode === "sci2-view" && selectedSci2Agente && (
                  <>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                        selectedSci2Agente.usuAtivo
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400"
                      )}
                    >
                      {selectedSci2Agente.usuAtivo ? (
                        <>
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Ativo
                        </>
                      ) : (
                        <>
                          <Ban className="h-2.5 w-2.5" />
                          Inativo
                        </>
                      )}
                    </span>

                    {selectedSci2Agente.usuGuincho && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
                        <Truck className="h-2.5 w-2.5" />
                        Guincho
                      </span>
                    )}
                  </>
                )}

                {sheetMode === "create" &&
                  sci2Id !== null &&
                  sci2Id !== undefined &&
                  sci2Id !== "" && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      <Database className="h-2.5 w-2.5" />
                      SCI2 ID: {sci2Id}
                    </span>
                  )}

                {sheetMode !== "create" &&
                  sheetMode !== "sci2-view" &&
                  selectedAgente && (
                    <>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                          selectedAgente.ativo === false
                            ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                        )}
                      >
                        {selectedAgente.ativo === false ? (
                          <>
                            <Ban className="h-2.5 w-2.5" />
                            Desabilitado
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Ativo
                          </>
                        )}
                      </span>

                      {selectedAgente.sci2Id !== null &&
                        selectedAgente.sci2Id !== undefined && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <Database className="h-2.5 w-2.5" />
                            SCI2 ID: {selectedAgente.sci2Id}
                          </span>
                        )}
                    </>
                  )}
              </div>

              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Novo Agente"
                  : sheetMode === "edit"
                  ? `Editar: ${selectedAgente?.nome}`
                  : sheetMode === "sci2-view"
                  ? selectedSci2Agente?.label || "Agente SCI2"
                  : selectedAgente?.nome || "Agente"}
              </SheetTitle>

              <SheetDescription>
                {sheetMode === "create"
                  ? "Preencha os dados cadastrais do agente e utilize o CEP para preencher cidade, UF e coordenadas automaticamente."
                  : sheetMode === "edit"
                  ? "Atualize os dados do agente de campo, coordenadas de localização ou informações financeiras."
                  : sheetMode === "sci2-view"
                  ? "Dados consultados da base externa SCI2 com resolução automática de cidade e UF pelas coordenadas."
                  : "Visualize as informações completas do agente ou utilize as ações abaixo para editar ou alterar o status."}
              </SheetDescription>
            </SheetHeader>

            {/* MODO VISUALIZAÇÃO SCI2 (ao clicar em um agente da aba Base SCI2) */}
            {sheetMode === "sci2-view" && selectedSci2Agente && (
              <div className="space-y-5 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Código / ID SCI2 */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Database className="h-3.5 w-3.5" />
                      Identificador SCI2
                    </div>
                    <p className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {selectedSci2Agente.value ?? "—"}
                    </p>
                  </div>

                  {/* Tipo / Guincho */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Truck className="h-3.5 w-3.5" />
                      Classificação
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold",
                          selectedSci2Agente.usuGuincho
                            ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                        )}
                      >
                        {selectedSci2Agente.usuGuincho
                          ? "Guincho (1)"
                          : "Não é guincho (0)"}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                        {selectedSci2Agente.usuAgente
                          ? "Agente (1)"
                          : "Não agente (0)"}
                      </span>
                    </div>
                  </div>

                  {/* Localidade resolvida via BUSCA_LTLN_API_URL */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Building2 className="h-3.5 w-3.5" />
                        Localidade (BUSCA_LTLN_API_URL)
                      </span>
                      {buscandoLocalidadeSci2 && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Consultando cidade...
                        </span>
                      )}
                    </div>

                    {buscandoLocalidadeSci2 ? (
                      <div className="flex items-center gap-2 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Buscando cidade e UF para as coordenadas do agente...
                      </div>
                    ) : selectedSci2Localidade ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                          <div>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                              Cidade
                            </span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {selectedSci2Localidade.cidade || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                              UF
                            </span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {selectedSci2Localidade.uf || "—"}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                              País
                            </span>
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {selectedSci2Localidade.pais || "Brasil"}
                            </span>
                          </div>
                        </div>

                        {(selectedSci2Localidade.address ||
                          selectedSci2Localidade.district ||
                          selectedSci2Localidade.cep) && (
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-200/70 pt-2 dark:border-zinc-800/70">
                            Referência próxima:{" "}
                            {[
                              selectedSci2Localidade.address,
                              selectedSci2Localidade.district,
                              selectedSci2Localidade.cep
                                ? `CEP ${selectedSci2Localidade.cep}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" • ")}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm italic text-zinc-500 dark:text-zinc-400">
                        {!selectedSci2CoordKey
                          ? "Este agente não possui coordenadas cadastradas no SCI2."
                          : selectedSci2LocalidadeEntry?.error ||
                            "Não foi possível identificar cidade e UF para estas coordenadas."}
                      </p>
                    )}
                  </div>

                  {/* Coordenadas SCI2 */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <MapPin className="h-3.5 w-3.5" />
                        Coordenadas (SCI2)
                      </span>
                      {selectedSci2MapsUrl && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                "Coordenadas",
                                `${selectedSci2Agente.parLat}, ${selectedSci2Agente.parLng}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            Copiar
                          </button>
                          <a
                            href={selectedSci2MapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Abrir no Mapa
                          </a>
                        </div>
                      )}
                    </div>

                    {selectedSci2CoordKey ? (
                      <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                        <div className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                          <span className="text-[10px] font-sans uppercase text-zinc-400 block">
                            Latitude (parLat)
                          </span>
                          <span className="text-zinc-900 dark:text-zinc-100">
                            {selectedSci2Agente.parLat}
                          </span>
                        </div>
                        <div className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                          <span className="text-[10px] font-sans uppercase text-zinc-400 block">
                            Longitude (parLng)
                          </span>
                          <span className="text-zinc-900 dark:text-zinc-100">
                            {selectedSci2Agente.parLng}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm italic text-zinc-500 dark:text-zinc-400">
                        Coordenadas não informadas.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MODO VISUALIZAÇÃO (quando clicamos em um agente da tabela) */}
            {sheetMode === "view" && selectedAgente && (
              <div className="space-y-5 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Rating e Gráfico de Radar */}
                  <div className="sm:col-span-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.04] dark:bg-amber-950/10 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        Rating e Desempenho
                      </span>
                      <div className="flex flex-col items-end gap-0.5">
                        <RatingStarsDisplay
                          estrelas={selectedAgente.rating?.estrelas}
                          media={selectedAgente.rating?.media}
                          quantidade={selectedAgente.rating?.quantidade}
                          size="md"
                        />
                        {selectedAgente.rating?.quantidade > 0 && (
                          <span className="text-[10.5px] font-mono text-zinc-500 dark:text-zinc-400">
                            Média exata:{" "}
                            {formatRatingMedia(selectedAgente.rating.media, 2)} /
                            5,0
                          </span>
                        )}
                      </div>
                    </div>

                    <AgentRadarChart
                      porUen={selectedAgente.rating?.porUen}
                      size={230}
                    />
                  </div>

                  {/* Grupo */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Users className="h-3.5 w-3.5" />
                      Grupo
                    </div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {selectedAgente.nomeGrupo || "Não informado"}
                    </p>
                  </div>

                  {/* Telefone */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Phone className="h-3.5 w-3.5" />
                        Telefone
                      </span>
                      {selectedAgente.telefone ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText("Telefone", selectedAgente.telefone)
                          }
                          title="Copiar número"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="font-mono text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {formatTelefoneDisplay(selectedAgente.telefone)}
                    </p>
                  </div>

                  {/* Chave PIX */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <Wallet className="h-3.5 w-3.5" />
                        Chave PIX
                      </span>
                      {selectedAgente.chavePix ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText("Chave PIX", selectedAgente.chavePix)
                          }
                          title="Copiar chave PIX"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 break-all">
                      {selectedAgente.chavePix || "Não informada"}
                    </p>
                  </div>

                  {/* Localidade */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <Building2 className="h-3.5 w-3.5" />
                      Localidade e Cobertura
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                      <div>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                          Cidade
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {selectedAgente.cidade || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                          UF
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {selectedAgente.uf || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                          País
                        </span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {selectedAgente.pais || "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* GeoPoint */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <MapPin className="h-3.5 w-3.5" />
                        Localização (GeoPoint)
                      </span>
                      {selectedMapsUrl && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                "Coordenadas",
                                `${selectedAgente.localizacao.latitude}, ${selectedAgente.localizacao.longitude}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            Copiar
                          </button>
                          <a
                            href={selectedMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Abrir no Mapa
                          </a>
                        </div>
                      )}
                    </div>

                    {selectedAgente.localizacao ? (
                      <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                        <div className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                          <span className="text-[10px] font-sans uppercase text-zinc-400 block">
                            Latitude
                          </span>
                          <span className="text-zinc-900 dark:text-zinc-100">
                            {selectedAgente.localizacao.latitude}
                          </span>
                        </div>
                        <div className="rounded-lg border border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
                          <span className="text-[10px] font-sans uppercase text-zinc-400 block">
                            Longitude
                          </span>
                          <span className="text-zinc-900 dark:text-zinc-100">
                            {selectedAgente.localizacao.longitude}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm italic text-zinc-500 dark:text-zinc-400">
                        Coordenadas não informadas.
                      </p>
                    )}
                  </div>

                  {/* Observações */}
                  <div className="sm:col-span-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <FileText className="h-3.5 w-3.5" />
                      Observações
                    </div>
                    <p className="text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {selectedAgente.observacoes ||
                        "Nenhuma observação registrada para este agente."}
                    </p>
                  </div>
                </div>

                {/* Metadados de registro */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                  <span>
                    Cadastrado em: {formatDataHora(selectedAgente.criadoEm)}
                  </span>
                  <span>
                    Atualizado em: {formatDataHora(selectedAgente.atualizadoEm)}
                  </span>
                </div>
              </div>
            )}

            {/* MODO CRIAÇÃO OU EDIÇÃO */}
            {(sheetMode === "create" || sheetMode === "edit") && (
              <form
                id="agente-sheet-form"
                onSubmit={handleSubmitForm}
                className="space-y-5 pt-2"
              >
                {/* Nome e Grupo */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="agente-nome">Nome do agente *</Label>
                    <div className="relative">
                      <UserCheck className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="agente-nome"
                        name="nome"
                        type="text"
                        required
                        placeholder="Ex.: Carlos Eduardo Silva"
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agente-grupo">Nome do Grupo</Label>
                    <div className="relative">
                      <Users className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="agente-grupo"
                        name="nomeGrupo"
                        type="text"
                        placeholder="Ex.: Equipe Sul / Grupo Alpha"
                        value={nomeGrupo}
                        onChange={(e) => setNomeGrupo(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Telefone (int) e Chave PIX */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="agente-telefone">Telefone (somente números) *</Label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="agente-telefone"
                        name="telefone"
                        type="tel"
                        inputMode="numeric"
                        required
                        placeholder="(47) 99999-9999"
                        value={telefone}
                        onChange={(e) =>
                          setTelefone(formatTelefoneInput(e.target.value))
                        }
                        className="pl-9 font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="agente-pix">Chave PIX</Label>
                    <div className="relative">
                      <Wallet className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                      <Input
                        id="agente-pix"
                        name="chavePix"
                        type="text"
                        placeholder="CPF, CNPJ, e-mail, celular ou chave aleatória"
                        value={chavePix}
                        onChange={(e) => setChavePix(e.target.value)}
                        className="pl-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Bloco de Localização com Consulta de CEP (BrasilAPI / IBGE) */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                        <Navigation className="h-3.5 w-3.5 text-zinc-500" />
                        Localidade e Geolocalização
                      </h3>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Busque pelo CEP para preencher cidade, UF, país e localização automaticamente; campos não preenchidos permanecem liberados para edição manual.
                      </p>
                    </div>

                    {buscandoCep && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 shrink-0">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Consultando CEP...
                      </span>
                    )}
                  </div>

                  {/* Consulta CEP */}
                  <div className="space-y-2">
                    <Label htmlFor="agente-cep">Buscar por CEP (opcional)</Label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                        <Input
                          id="agente-cep"
                          name="cep"
                          type="text"
                          inputMode="numeric"
                          maxLength={9}
                          placeholder="00000-000"
                          value={cep}
                          onChange={handleCepChange}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleBuscarCep();
                            }
                          }}
                          className="pl-9 font-mono"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleBuscarCep()}
                        disabled={buscandoCep}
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

                    {cepInfo && (
                      <div className="flex items-start justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-medium text-zinc-900 dark:text-zinc-100">
                            {[cepInfo.street, cepInfo.neighborhood]
                              .filter(Boolean)
                              .join(" • ") || "Endereço localizado"}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {cepInfo.city} - {cepInfo.state}
                            {cepInfo.ibgeCity
                              ? ` • Cód. IBGE: ${cepInfo.ibgeCity}`
                              : ""}
                            {!cepInfo.hasCoords &&
                              " • Coordenadas indisponíveis para este CEP (preencha manualmente)."}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleLimparCep}
                          title="Limpar CEP e liberar edição manual"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Limpar CEP
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Cidade, UF e País */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5 space-y-1.5">
                      <Label htmlFor="agente-cidade">Cidade</Label>
                      <Input
                        id="agente-cidade"
                        name="cidade"
                        type="text"
                        placeholder={
                          buscandoCep ? "Buscando CEP..." : "Ex.: Blumenau"
                        }
                        value={cidade}
                        disabled={buscandoCep || cepAutoFilled.cidade}
                        title={
                          buscandoCep
                            ? "Aguarde a consulta do CEP"
                            : cepAutoFilled.cidade
                            ? "Preenchido automaticamente pelo CEP"
                            : undefined
                        }
                        onChange={(e) => setCidade(e.target.value)}
                      />
                    </div>

                    <div className="sm:col-span-3 space-y-1.5">
                      <Label htmlFor="agente-uf">UF</Label>
                      <Input
                        id="agente-uf"
                        name="uf"
                        type="text"
                        maxLength={10}
                        placeholder={buscandoCep ? "..." : "Ex.: SC"}
                        value={uf}
                        disabled={buscandoCep || cepAutoFilled.uf}
                        title={
                          buscandoCep
                            ? "Aguarde a consulta do CEP"
                            : cepAutoFilled.uf
                            ? "Preenchido automaticamente pelo CEP"
                            : undefined
                        }
                        onChange={(e) => setUf(e.target.value.toUpperCase())}
                        className="uppercase"
                      />
                    </div>

                    <div className="sm:col-span-4 space-y-1.5">
                      <Label htmlFor="agente-pais">País</Label>
                      <div className="relative">
                        <Globe className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                        <Input
                          id="agente-pais"
                          name="pais"
                          type="text"
                          placeholder={buscandoCep ? "..." : "Brasil"}
                          value={pais}
                          disabled={buscandoCep || cepAutoFilled.pais}
                          title={
                            buscandoCep
                              ? "Aguarde a consulta do CEP"
                              : cepAutoFilled.pais
                              ? "Preenchido automaticamente pelo CEP"
                              : undefined
                          }
                          onChange={(e) => setPais(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Coordenadas GeoPoint */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs">
                        Localização GeoPoint (Latitude / Longitude)
                      </Label>
                      {!buscandoCep &&
                        !cepAutoFilled.localizacao &&
                        (latitude || longitude) && (
                          <button
                            type="button"
                            onClick={() => {
                              setLatitude("");
                              setLongitude("");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                            Limpar coordenadas
                          </button>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Input
                          id="agente-latitude"
                          name="latitude"
                          type="text"
                          inputMode="decimal"
                          placeholder={
                            buscandoCep
                              ? "Buscando coordenadas..."
                              : "Latitude (ex.: -26.9244749)"
                          }
                          value={latitude}
                          disabled={buscandoCep || cepAutoFilled.localizacao}
                          title={
                            buscandoCep
                              ? "Aguarde a consulta do CEP"
                              : cepAutoFilled.localizacao
                              ? "Preenchido automaticamente pelo CEP"
                              : undefined
                          }
                          onChange={handleLatitudeChange}
                          className="font-mono text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Input
                          id="agente-longitude"
                          name="longitude"
                          type="text"
                          inputMode="decimal"
                          placeholder={
                            buscandoCep
                              ? "Buscando coordenadas..."
                              : "Longitude (ex.: -49.0629788)"
                          }
                          value={longitude}
                          disabled={buscandoCep || cepAutoFilled.localizacao}
                          title={
                            buscandoCep
                              ? "Aguarde a consulta do CEP"
                              : cepAutoFilled.localizacao
                              ? "Preenchido automaticamente pelo CEP"
                              : undefined
                          }
                          onChange={(e) => setLongitude(e.target.value)}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Observações */}
                <div className="space-y-2">
                  <Label htmlFor="agente-observacoes">Observações</Label>
                  <textarea
                    id="agente-observacoes"
                    name="observacoes"
                    rows={3}
                    placeholder="Disponibilidade de horários, veículo, equipamentos, área de atuação..."
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-none"
                  />
                </div>
              </form>
            )}
          </div>

          <SheetFooter className="sm:justify-between gap-2">
            {sheetMode === "sci2-view" && selectedSci2Agente ? (
              <React.Fragment key="footer-sci2-view">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 self-center">
                  Fonte externa SCI2 (somente leitura)
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-sci2-close"
                    type="button"
                    variant="outline"
                    onClick={() => setSheetOpen(false)}
                  >
                    Fechar
                  </Button>
                  <Button
                    key="btn-sci2-import"
                    type="button"
                    disabled={!podeCadastrar || buscandoLocalidadeSci2}
                    onClick={handleImportSci2Agent}
                    title={
                      !podeCadastrar
                        ? "Sem permissão para cadastrar agentes (cadastrar_agentes_campo = true)"
                        : buscandoLocalidadeSci2
                        ? "Aguarde a consulta da cidade pelas coordenadas"
                        : "Pré-preencher cadastro na base AESIR com os dados deste agente"
                    }
                    className={cn(
                      !podeCadastrar &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <ArrowDownToLine className="h-4 w-4" />
                    Importar para Agentes de Campo
                  </Button>
                </div>
              </React.Fragment>
            ) : sheetMode === "view" && selectedAgente ? (
              <React.Fragment key="footer-view">
                <Button
                  key="btn-view-toggle-status"
                  type="button"
                  variant={
                    selectedAgente.ativo === false ? "outline" : "destructive"
                  }
                  disabled={togglingStatus || !podeEditar}
                  onClick={handleToggleAtivo}
                  title={
                    !podeEditar
                      ? "Sem permissão para desabilitar/reabilitar agentes (editar_agentes_campo = true)"
                      : selectedAgente.ativo === false
                      ? "Reabilitar este agente"
                      : "Desabilitar este agente"
                  }
                  className={cn(
                    !podeEditar &&
                      "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                  )}
                >
                  {togglingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Atualizando...
                    </>
                  ) : selectedAgente.ativo === false ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Reabilitar Agente
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4" />
                      Desabilitar Agente
                    </>
                  )}
                </Button>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-view-close"
                    type="button"
                    variant="outline"
                    onClick={() => setSheetOpen(false)}
                  >
                    Fechar
                  </Button>
                  <Button
                    key="btn-view-enter-edit"
                    type="button"
                    disabled={!podeEditar}
                    onClick={handleEnterEditMode}
                    title={
                      !podeEditar
                        ? "Sem permissão para editar agentes (editar_agentes_campo = true)"
                        : "Editar informações deste agente"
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
            ) : sheetMode === "edit" && selectedAgente ? (
              <React.Fragment key="footer-edit">
                <Button
                  key="btn-edit-toggle-status"
                  type="button"
                  variant={
                    selectedAgente.ativo === false ? "outline" : "destructive"
                  }
                  disabled={togglingStatus || submitting || !podeEditar}
                  onClick={handleToggleAtivo}
                  title={
                    !podeEditar
                      ? "Sem permissão: editar_agentes_campo = true necessário"
                      : undefined
                  }
                >
                  {togglingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Atualizando...
                    </>
                  ) : selectedAgente.ativo === false ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Reabilitar
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4" />
                      Desabilitar
                    </>
                  )}
                </Button>

                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-edit-cancel"
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => {
                      resetForm(selectedAgente);
                      setSheetMode("view");
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    key="btn-edit-submit"
                    type="submit"
                    form="agente-sheet-form"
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
              <React.Fragment key="footer-create">
                <div />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
                  <Button
                    key="btn-create-cancel"
                    type="button"
                    variant="outline"
                    disabled={submitting}
                    onClick={() => setSheetOpen(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    key="btn-create-submit"
                    type="submit"
                    form="agente-sheet-form"
                    disabled={submitting || buscandoCep || !podeCadastrar}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Cadastrando...
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        Cadastrar Agente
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
