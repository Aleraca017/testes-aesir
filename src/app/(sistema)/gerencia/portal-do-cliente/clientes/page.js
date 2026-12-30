"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Building,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Palette,
  Network,
  Users,
  Layers,
  ClipboardList,
  Check,
  X,
  CheckCircle2,
  Clock,
  Coins,
  Shield,
  Activity,
  Ticket,
  Radar,
  Globe,
  Smile,
  Eye,
  HatGlasses,
  Link2,
  Unlink,
  Download,
  ChevronDown,
  Package,
  ShoppingBag,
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
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const WEBMONITORAMENTO_SUBMODULOS = [
  {
    chave: "monitoramentoWebCargas",
    nome: "Cargas",
    nomeCompleto: "Web Monitoramento - Cargas",
    descricao: "Rastreio e monitoramento de cargas e ocorrências.",
    icone: Package,
  },
  {
    chave: "monitoramentoWebSentimento",
    nome: "Sentimento",
    nomeCompleto: "Web Monitoramento - Sentimento",
    descricao: "Classificação analítica de menções e polaridade.",
    icone: Smile,
  },
  {
    chave: "monitoramentoWebRedesSociais",
    nome: "Redes Sociais",
    nomeCompleto: "Web Monitoramento - Redes Sociais",
    descricao: "Varredura contínua e inteligência em plataformas sociais.",
    icone: Radar,
  },
  {
    chave: "monitoramentoWebMarketplace",
    nome: "Marketplaces",
    nomeCompleto: "Web Monitoramento - Marketplaces",
    descricao: "Monitoramento de anúncios e produtos em marketplaces.",
    icone: ShoppingBag,
  },
];

const MODULOS_DEFINICAO = [
  {
    chave: "protection",
    nome: "Protection",
    descricao: "Módulo tático e defesa contra exposições corporativas.",
    icone: Shield,
  },
  {
    chave: "tickets",
    nome: "Tickets",
    descricao: "Sistema integrado de chamados, suporte e despachos.",
    icone: Ticket,
  },
  {
    chave: "sindicancias",
    nome: "Sindicâncias",
    descricao: "Sindicâncias e Perícias",
    icone: HatGlasses,
  },
];

const CORES_PRESET = [
  { hex: "#3b82f6", nome: "Azul Corporativo" },
  { hex: "#10b981", nome: "Esmeralda" },
  { hex: "#f59e0b", nome: "Âmbar" },
  { hex: "#ef4444", nome: "Vermelho" },
  { hex: "#8b5cf6", nome: "Roxo" },
  { hex: "#ec4899", nome: "Rosa" },
  { hex: "#71717a", nome: "Grafite" },
];

export default function GerenciaClientesPage() {
  const { apiFetch } = useApiAuth();
  const [clientes, setClientes] = useState([]);
  const [auxiliares, setAuxiliares] = useState({
    uens: [],
    diretorias: [],
    solicitacoes: [],
  });
  const [loadingUens, setLoadingUens] = useState(false);
  const [loadingSolicitacoes, setLoadingSolicitacoes] = useState(false);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const podeGerenciarClientes = Boolean(minhasPermissoes?.gerenciar_clientes);

  // Estado da Sheet (metade da tela lg:w-1/2)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedCliente, setSelectedCliente] = useState(null);

  // Formulário
  const [nome, setNome] = useState("");
  const [corSistema, setCorSistema] = useState("#3b82f6");
  const [uenResponsavelId, setUenResponsavelId] = useState("");
  const [times, setTimes] = useState([]);
  const [visibilidadeTimes, setVisibilidadeTimes] = useState({});
  const [novoTimeInput, setNovoTimeInput] = useState("");
  const [modulosContratados, setModulosContratados] = useState({
    monitoramentoWebRedesSociais: { ativo: false },
    monitoramentoWebSentimento: { ativo: false },
    monitoramentoWebCargas: { ativo: false },
    monitoramentoWebMarketplace: { ativo: false },
    protection: { ativo: false },
    tickets: { ativo: false },
    sindicancias: { ativo: false },
  });
  const [tiposPermitidos, setTiposPermitidos] = useState({});
  const [sci2CliId, setSci2CliId] = useState(null);
  const [sci2CliNome, setSci2CliNome] = useState("");
  const [sci2Clientes, setSci2Clientes] = useState([]);
  const [loadingSci2, setLoadingSci2] = useState(false);
  const [sci2Loaded, setSci2Loaded] = useState(false);
  const [sci2Search, setSci2Search] = useState("");
  const [sci2ImportMode, setSci2ImportMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [webDropdownOpen, setWebDropdownOpen] = useState(false);
  const webDropdownRef = useRef(null);

  useEffect(() => {
    if (!webDropdownOpen) return;

    function handleClickOutside(event) {
      if (
        webDropdownRef.current &&
        !webDropdownRef.current.contains(event.target)
      ) {
        setWebDropdownOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setWebDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [webDropdownOpen]);

  const carregarDados = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar clientes", {
          description: data.error || "Não foi possível carregar os registros.",
        });
        return;
      }

      setClientes(data.clientes || []);
      setMinhasPermissoes(data.minhasPermissoes || {});
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível consultar os clientes cadastrados.",
      });
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = useCallback(() => {
    setLoadingList(true);
    carregarDados();
  }, [carregarDados]);

  useEffect(() => {
    let isMounted = true;
    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar clientes", {
            description: data.error || "Não foi possível carregar os registros.",
          });
          setLoadingList(false);
          return;
        }

        setClientes(data.clientes || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os clientes cadastrados.",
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

  // Busca UENs e Diretorias em tempo real apenas quando o usuário clica no select de UEN
  const handleFetchUensOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingUens(true);
      try {
        const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes?scope=uens", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (response.ok) {
          setAuxiliares((prev) => ({
            ...prev,
            uens: data.uens || [],
            diretorias: data.diretorias || [],
          }));
        }
      } catch {
        toast.error("Erro ao carregar UENs", {
          description: "Não foi possível buscar a lista atualizada de UENs.",
        });
      } finally {
        setLoadingUens(false);
      }
    },
    [apiFetch]
  );

  // Busca modelos de Solicitações em tempo real apenas quando o usuário clica no select para adicionar uma solicitação permitida
  const handleFetchSolicitacoesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen) return;
      setLoadingSolicitacoes(true);
      try {
        const response = await apiFetch(
          "/api/gerencia/portal-do-cliente/clientes?scope=solicitacoes",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setAuxiliares((prev) => ({
            ...prev,
            solicitacoes: data.solicitacoes || [],
          }));
        }
      } catch {
        toast.error("Erro ao carregar solicitações", {
          description:
            "Não foi possível buscar os modelos de solicitação cadastrados.",
        });
      } finally {
        setLoadingSolicitacoes(false);
      }
    },
    [apiFetch]
  );

  // Busca clientes do SCI2 sob demanda (/cliente/dropdown)
  const handleFetchSci2Clientes = useCallback(
    async ({ prefillSearch } = {}) => {
      if (prefillSearch !== undefined) {
        setSci2Search(prefillSearch);
      }
      setLoadingSci2(true);
      try {
        const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes?scope=sci2", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) {
          toast.error("Erro ao consultar SCI2", {
            description:
              data.error || "Não foi possível carregar os clientes do SCI2.",
          });
          return;
        }
        setSci2Clientes(data.clientesSci2 || []);
        setSci2Loaded(true);
      } catch {
        toast.error("Falha de conexão com SCI2", {
          description: "Não foi possível consultar os clientes do SCI2.",
        });
      } finally {
        setLoadingSci2(false);
      }
    },
    [apiFetch]
  );

  // Abertura para Criação
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para cadastrar clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSheetMode("create");
    setSci2ImportMode(false);
    setSelectedCliente(null);
    setNome("");
    setCorSistema("#3b82f6");
    setUenResponsavelId("");
    setTimes([]);
    setVisibilidadeTimes({});
    setNovoTimeInput("");
    setModulosContratados({
      monitoramentoWebRedesSociais: { ativo: false },
      monitoramentoWebSentimento: { ativo: false },
      monitoramentoWebCargas: { ativo: false },
      monitoramentoWebMarketplace: { ativo: false },
      protection: { ativo: false },
      tickets: { ativo: false },
      sindicancias: { ativo: false },
    });
    setTiposPermitidos({});
    setSci2CliId(null);
    setSci2CliNome("");
    setSci2Search("");
    setWebDropdownOpen(false);
    setSheetOpen(true);
  };

  // Abertura para Trazer Cliente do SCI2
  const handleOpenImportSci2Sheet = () => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para cadastrar clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSheetMode("create");
    setSci2ImportMode(true);
    setSelectedCliente(null);
    setNome("");
    setCorSistema("#3b82f6");
    setUenResponsavelId("");
    setTimes([]);
    setVisibilidadeTimes({});
    setNovoTimeInput("");
    setModulosContratados({
      monitoramentoWebRedesSociais: { ativo: false },
      monitoramentoWebSentimento: { ativo: false },
      monitoramentoWebCargas: { ativo: false },
      monitoramentoWebMarketplace: { ativo: false },
      protection: { ativo: false },
      tickets: { ativo: false },
      sindicancias: { ativo: false },
    });
    setTiposPermitidos({});
    setSci2CliId(null);
    setSci2CliNome("");
    setSci2Search("");
    setWebDropdownOpen(false);
    setSheetOpen(true);
    if (!sci2Loaded) {
      handleFetchSci2Clientes({ prefillSearch: "" });
    }
  };

  // Abertura para Edição
  const handleOpenEditSheet = (cliente) => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para editar clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSheetMode("edit");
    setSci2ImportMode(false);
    setSelectedCliente(cliente);
    setNome(cliente.nome || "");
    setCorSistema(cliente.corSistema || "#3b82f6");
    setUenResponsavelId(cliente.uenResponsavelId || "");
    const clienteTimes = Array.isArray(cliente.times) ? [...cliente.times] : [];
    setTimes(clienteTimes);
    const initialVisibilidade = {};
    for (const t of clienteTimes) {
      const savedList = Array.isArray(cliente.visibilidadeTimes?.[t])
        ? cliente.visibilidadeTimes[t].filter((v) => clienteTimes.includes(v))
        : [t];
      initialVisibilidade[t] = savedList.includes(t)
        ? savedList
        : [t, ...savedList];
    }
    setVisibilidadeTimes(initialVisibilidade);
    setNovoTimeInput("");
    setModulosContratados({
      monitoramentoWebRedesSociais: { ativo: false },
      monitoramentoWebSentimento: { ativo: false },
      monitoramentoWebCargas: { ativo: false },
      monitoramentoWebMarketplace: { ativo: false },
      protection: { ativo: false },
      tickets: { ativo: false },
      sindicancias: { ativo: false },
      ...(cliente.modulosContratados || {}),
    });
    setTiposPermitidos(cliente.tiposPermitidos || {});
    setSci2CliId(
      Number.isInteger(cliente.sci2_cliId) ? cliente.sci2_cliId : null
    );
    setSci2CliNome(cliente.sci2_cliNome || "");
    setSci2Search(cliente.nome || "");
    setWebDropdownOpen(false);
    setSheetOpen(true);
  };

  const handleSelectSci2Cliente = (item) => {
    if (!podeGerenciarClientes || !item) return;
    setSci2CliId(item.value);
    setSci2CliNome(item.label);
    if (sheetMode === "create" && (sci2ImportMode || !nome.trim())) {
      setNome(item.label);
    }
  };

  const handleClearSci2Link = () => {
    if (!podeGerenciarClientes) return;
    setSci2CliId(null);
    setSci2CliNome("");
  };

  // Adicionar Time
  const handleAddTime = () => {
    if (!podeGerenciarClientes) return;
    const trimmed = novoTimeInput.trim();
    if (!trimmed) return;
    if (times.includes(trimmed)) {
      toast.info("Time já adicionado");
      return;
    }
    setTimes((prev) => [...prev, trimmed]);
    setVisibilidadeTimes((prev) => ({
      ...prev,
      [trimmed]: [trimmed],
    }));
    setNovoTimeInput("");
  };

  // Remover Time
  const handleRemoveTime = (timeToRemove) => {
    if (!podeGerenciarClientes) return;
    setTimes((prev) => prev.filter((t) => t !== timeToRemove));
    // Remove o time do mapa de visibilidade entre times
    setVisibilidadeTimes((prev) => {
      const updated = {};
      for (const [origem, lista] of Object.entries(prev)) {
        if (origem === timeToRemove) continue;
        updated[origem] = Array.isArray(lista)
          ? lista.filter((t) => t !== timeToRemove)
          : [origem];
      }
      return updated;
    });
    // Limpa o time removido das configurações de solicitações permitidas
    setTiposPermitidos((prev) => {
      const updated = { ...prev };
      for (const [key, val] of Object.entries(updated)) {
        if (Array.isArray(val?.times) && val.times.includes(timeToRemove)) {
          updated[key] = {
            ...val,
            times: val.times.filter((t) => t !== timeToRemove),
          };
        }
      }
      return updated;
    });
  };

  // Alternar se o `timeOrigem` pode visualizar solicitações do `timeAlvo`
  const handleToggleVisibilidadeTime = (timeOrigem, timeAlvo) => {
    if (!podeGerenciarClientes) return;
    // Um time sempre enxerga suas próprias solicitações
    if (timeOrigem === timeAlvo) return;

    setVisibilidadeTimes((prev) => {
      const listaAtual = Array.isArray(prev[timeOrigem])
        ? prev[timeOrigem]
        : [timeOrigem];
      const jaEnxerga = listaAtual.includes(timeAlvo);
      const novaLista = jaEnxerga
        ? listaAtual.filter((t) => t !== timeAlvo)
        : [...listaAtual, timeAlvo];

      if (!novaLista.includes(timeOrigem)) {
        novaLista.unshift(timeOrigem);
      }

      return {
        ...prev,
        [timeOrigem]: novaLista,
      };
    });
  };

  // Alternar Módulo Contratado
  const handleToggleModulo = (chave) => {
    if (!podeGerenciarClientes) return;
    setModulosContratados((prev) => ({
      ...prev,
      [chave]: {
        ...(prev[chave] || {}),
        ativo: !prev[chave]?.ativo,
      },
    }));
  };

  // Adicionar ou Remover Permissão de Solicitação
  const handleAddSolicitacaoPermitida = (solicId) => {
    if (!podeGerenciarClientes || !solicId) return;
    const solic = auxiliares.solicitacoes.find((s) => s.id === solicId);
    if (!solic) return;

    setTiposPermitidos((prev) => {
      if (prev[solic.id]) return prev;
      const uenObj = auxiliares.uens.find((u) => u.id === uenResponsavelId);
      const resolvedUenNome =
        uenObj?.nome ||
        (sheetMode === "edit" &&
        selectedCliente?.uenResponsavelId === uenResponsavelId
          ? selectedCliente?.uenResponsavelNome
          : "") ||
        "";

      return {
        ...prev,
        [solic.id]: {
          nome: solic.nome || "Solicitação",
          sla: solic.slaPadrao ?? 24,
          valor: solic.valorPadrao ?? 0,
          uenId: uenResponsavelId || "",
          uenNome: resolvedUenNome,
          times: [],
        },
      };
    });
  };

  const handleRemoveSolicitacaoPermitida = (solicId) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => {
      const copy = { ...prev };
      delete copy[solicId];
      return copy;
    });
  };

  // Atualizar campo em solicitação permitida
  const handleUpdateTipoPermitido = (solicId, field, value) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => {
      const current = prev[solicId] || {};
      const extra = {};
      if (field === "uenId") {
        const foundUen = auxiliares.uens.find((u) => u.id === value);
        if (foundUen) {
          extra.uenNome = foundUen.nome;
        }
      }
      return {
        ...prev,
        [solicId]: {
          ...current,
          [field]: value,
          ...extra,
        },
      };
    });
  };

  // Alternar Time vinculado a uma solicitação permitida
  const handleToggleTimeInTipoPermitido = (solicId, timeNome) => {
    if (!podeGerenciarClientes) return;
    setTiposPermitidos((prev) => {
      const current = prev[solicId] || {};
      const currentTimes = Array.isArray(current.times) ? current.times : [];
      const hasTime = currentTimes.includes(timeNome);

      const nextTimes = hasTime
        ? currentTimes.filter((t) => t !== timeNome)
        : [...currentTimes, timeNome];

      return {
        ...prev,
        [solicId]: {
          ...current,
          times: nextTimes,
        },
      };
    });
  };

  // Submissão do formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para salvar alterações de clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setSubmitting(true);

    const listaTimesFinal = [...times];
    const pendingTime = novoTimeInput.trim();
    if (pendingTime && !listaTimesFinal.includes(pendingTime)) {
      listaTimesFinal.push(pendingTime);
    }

    const visibilidadeFinal = { ...visibilidadeTimes };
    for (const t of listaTimesFinal) {
      if (!Array.isArray(visibilidadeFinal[t])) {
        visibilidadeFinal[t] = [t];
      } else if (!visibilidadeFinal[t].includes(t)) {
        visibilidadeFinal[t] = [t, ...visibilidadeFinal[t]];
      }
    }

    const payload = {
      nome,
      corSistema,
      uenResponsavelId,
      times: listaTimesFinal,
      visibilidadeTimes: visibilidadeFinal,
      modulosContratados,
      tiposPermitidos,
      sci2_cliId: sci2CliId,
      sci2_cliNome: sci2CliNome,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao cadastrar", {
            description: data.error || "Verifique os campos informados.",
          });
          setSubmitting(false);
          return;
        }

        toast.success("Cliente cadastrado com sucesso", {
          description: `${data.cliente.nome} registrado no sistema.`,
        });

        setClientes((prev) =>
          [...prev, data.cliente].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedCliente) {
        const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedCliente.id,
            ...payload,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao atualizar", {
            description: data.error || "Não foi possível salvar as alterações.",
          });
          setSubmitting(false);
          return;
        }

        toast.success("Cliente atualizado", {
          description: `Configurações de ${nome} salvas com sucesso.`,
        });

        carregarDados();
        setSheetOpen(false);
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao comunicar com o servidor.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Excluir Cliente
  const handleDelete = async (cliente) => {
    if (!podeGerenciarClientes) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para excluir clientes (gerenciar_clientes = true).",
      });
      return;
    }
    setDeletingId(cliente.id);
    try {
      const response = await apiFetch("/api/gerencia/portal-do-cliente/clientes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cliente.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao remover", {
          description: data.error || "Tente novamente em instantes.",
        });
        setDeletingId(null);
        return;
      }

      setClientes((prev) => prev.filter((c) => c.id !== cliente.id));
      toast.info("Cliente removido", {
        description: `${cliente.nome} foi excluído do sistema.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a remoção.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const uenSelecionadaInfo = React.useMemo(() => {
    if (!uenResponsavelId) return null;
    const found = auxiliares.uens.find((u) => u.id === uenResponsavelId);
    if (found) return found;
    if (
      sheetMode === "edit" &&
      selectedCliente?.uenResponsavelId === uenResponsavelId
    ) {
      return {
        id: selectedCliente.uenResponsavelId,
        nome: selectedCliente.uenResponsavelNome || "UEN vinculada",
        diretoriaID: selectedCliente.diretoriaResponsavelId || "",
        diretoriaNome: selectedCliente.diretoriaResponsavelNome || "",
      };
    }
    return null;
  }, [uenResponsavelId, auxiliares.uens, sheetMode, selectedCliente]);

  const opcoesUens = React.useMemo(() => {
    const base = auxiliares.uens.map((u) => {
      const dir = auxiliares.diretorias.find((d) => d.id === u.diretoriaID);
      const dirNome = dir?.nome || u.diretoriaNome;
      return {
        value: u.id,
        label: u.nome,
        description: dirNome ? `Diretoria: ${dirNome}` : undefined,
      };
    });

    if (
      sheetMode === "edit" &&
      selectedCliente?.uenResponsavelId &&
      !base.some((opt) => opt.value === selectedCliente.uenResponsavelId)
    ) {
      base.unshift({
        value: selectedCliente.uenResponsavelId,
        label: selectedCliente.uenResponsavelNome || "UEN vinculada",
        description: selectedCliente.diretoriaResponsavelNome
          ? `Diretoria: ${selectedCliente.diretoriaResponsavelNome}`
          : undefined,
      });
    }

    for (const cfg of Object.values(tiposPermitidos)) {
      if (
        cfg?.uenId &&
        !base.some((opt) => opt.value === cfg.uenId)
      ) {
        base.push({
          value: cfg.uenId,
          label: cfg.uenNome || "UEN vinculada",
        });
      }
    }

    return base;
  }, [
    auxiliares.uens,
    auxiliares.diretorias,
    sheetMode,
    selectedCliente,
    tiposPermitidos,
  ]);

  const opcoesSolicitacoesParaAdicionar = React.useMemo(() => {
    return auxiliares.solicitacoes
      .filter((s) => !tiposPermitidos[s.id])
      .map((s) => ({
        value: s.id,
        label: s.nome,
        description: `SLA padrão: ${s.slaPadrao ?? 24}h • Valor padrão: R$ ${s.valorPadrao ?? 0}`,
      }));
  }, [auxiliares.solicitacoes, tiposPermitidos]);

  const sci2VinculadosMap = React.useMemo(() => {
    const map = new Map();
    for (const c of clientes) {
      if (Number.isInteger(c.sci2_cliId)) {
        map.set(c.sci2_cliId, c);
      }
    }
    return map;
  }, [clientes]);

  const sci2ClientesFiltrados = React.useMemo(() => {
    const termo = sci2Search.toLowerCase().trim();
    if (!termo) return sci2Clientes;
    return sci2Clientes.filter(
      (item) =>
        item.label.toLowerCase().includes(termo) ||
        String(item.value).includes(termo)
    );
  }, [sci2Clientes, sci2Search]);

  const clientesFiltrados = clientes.filter((c) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    return (
      c.nome?.toLowerCase().includes(termo) ||
      c.uenResponsavelNome?.toLowerCase().includes(termo) ||
      c.diretoriaResponsavelNome?.toLowerCase().includes(termo) ||
      c.sci2_cliNome?.toLowerCase().includes(termo) ||
      String(c.sci2_cliId ?? "").includes(termo) ||
      c.times?.some((t) => t.toLowerCase().includes(termo))
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="clientes-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Portal do Cliente</span>
            <span>&bull;</span>
            <span>Clientes</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <Building className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Gestão de Clientes
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Configure clientes corporativos, identidade cromática, UEN/Diretoria responsável, times, módulos e solicitações autorizadas.
          </p>
        </div>

        <div data-tour="clientes-acoes" className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loadingList}
          >
            <RefreshCw
              className={cn("h-4 w-4", loadingList && "animate-spin")}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={!podeGerenciarClientes}
            onClick={handleOpenImportSci2Sheet}
            title={
              !podeGerenciarClientes
                ? "Sem permissão para cadastrar clientes (gerenciar_clientes = true)"
                : "Selecionar e trazer um cliente do sistema SCI2"
            }
            className={cn(
              !podeGerenciarClientes &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Download className="h-4 w-4" />
            Trazer do SCI2
          </Button>

          <Button
            type="button"
            disabled={!podeGerenciarClientes}
            onClick={handleOpenCreateSheet}
            title={
              !podeGerenciarClientes
                ? "Sem permissão para cadastrar clientes (gerenciar_clientes = true)"
                : "Cadastrar novo cliente"
            }
            className={cn(
              !podeGerenciarClientes &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Cadastrar Cliente
          </Button>
        </div>
      </motion.div>

      {/* Tabela Principal (shadcn Table) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div data-tour="clientes-busca" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome, UEN, diretoria ou time..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{clientesFiltrados.length}</strong> cliente(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando lista de clientes...</span>
              </div>
            ) : clientesFiltrados.length === 0 ? (
              <div data-tour="clientes-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <Building className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum cliente cadastrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Cadastrar Cliente&rdquo; para criar o primeiro registro.
                </p>
              </div>
            ) : (
              <div data-tour="clientes-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/4">Cliente</TableHead>
                      <TableHead className="w-1/5">UEN / Diretoria</TableHead>
                      <TableHead>Times</TableHead>
                      <TableHead>Módulos Ativos</TableHead>
                      <TableHead className="w-28 text-center">Permissões</TableHead>
                      <TableHead className="text-right w-36">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clientesFiltrados.map((c) => {
                      const isDeleting = deletingId === c.id;
                      const webModulosAtivos = WEBMONITORAMENTO_SUBMODULOS.filter(
                        (m) => c.modulosContratados?.[m.chave]?.ativo
                      );
                      const modulosAtivos = MODULOS_DEFINICAO.filter(
                        (m) => c.modulosContratados?.[m.chave]?.ativo
                      );
                      const qtdPermitidas = Object.keys(
                        c.tiposPermitidos || {}
                      ).length;

                      return (
                        <TableRow key={c.id}>
                          {/* Nome e Cor */}
                          <TableCell className="font-semibold text-zinc-900 dark:text-zinc-100 align-top">
                            <div className="space-y-1">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white dark:ring-zinc-900 shadow-xs"
                                  style={{ backgroundColor: c.corSistema || "#3b82f6" }}
                                  title={`Cor do Sistema: ${c.corSistema}`}
                                />
                                <Tooltip
                                  content={c.nome}
                                  onlyWhenTruncated
                                  hideFromScreenReader
                                  className="flex-1 min-w-0"
                                >
                                  <span className="block truncate">
                                    {c.nome}
                                  </span>
                                </Tooltip>
                              </div>
                              {Number.isInteger(c.sci2_cliId) && (
                                <div className="pl-6">
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300">
                                    <Link2 className="h-2.5 w-2.5 shrink-0" />
                                    SCI2 #{c.sci2_cliId}
                                    {c.sci2_cliNome ? ` • ${c.sci2_cliNome}` : ""}
                                  </span>
                                </div>
                              )}
                            </div>
                          </TableCell>

                          {/* UEN / Diretoria */}
                          <TableCell className="text-xs align-top">
                            <div className="space-y-0.5">
                              <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                                {c.uenResponsavelNome || "UEN não informada"}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {c.diretoriaResponsavelNome || "Diretoria não informada"}
                              </p>
                            </div>
                          </TableCell>

                          {/* Times */}
                          <TableCell className="text-xs align-top">
                            {c.times?.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum time
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {c.times?.map((t, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Módulos Contratados */}
                          <TableCell className="text-xs align-top">
                            {webModulosAtivos.length === 0 &&
                            modulosAtivos.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum módulo
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {webModulosAtivos.length > 0 && (
                                  <span
                                    title={`Web Monitoramento: ${webModulosAtivos
                                      .map((m) => m.nome)
                                      .join(", ")}`}
                                    className="inline-flex flex-wrap items-center gap-1 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                                  >
                                    <Globe className="h-3 w-3 shrink-0" />
                                    <span>Web Monitoramento:</span>
                                    <span className="font-semibold">
                                      {webModulosAtivos
                                        .map((m) => m.nome)
                                        .join(", ")}
                                    </span>
                                  </span>
                                )}
                                {modulosAtivos.map((mod) => (
                                  <span
                                    key={mod.chave}
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"
                                  >
                                    <Check className="h-3 w-3" />
                                    {mod.nome}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>

                          {/* Permissões */}
                          <TableCell className="text-center align-top">
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300">
                              <ClipboardList className="h-3 w-3 text-zinc-500" />
                              {qtdPermitidas}
                            </span>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarClientes}
                                onClick={() => handleOpenEditSheet(c)}
                                title={
                                  !podeGerenciarClientes
                                    ? "Sem permissão para editar clientes (gerenciar_clientes = true)"
                                    : "Editar cliente"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeGerenciarClientes &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </Button>

                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isDeleting || !podeGerenciarClientes}
                                onClick={() => handleDelete(c)}
                                title={
                                  !podeGerenciarClientes
                                    ? "Sem permissão para excluir clientes (gerenciar_clientes = true)"
                                    : "Excluir cliente"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarClientes &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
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
          </CardContent>
        </Card>
      </motion.div>

      {/* Sheet de Metade da Tela (lg:w-1/2) para Criação e Edição */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <Building className="h-3.5 w-3.5" />
                {sheetMode === "create" ? "Novo Cliente" : "Edição de Cliente"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? sci2ImportMode
                    ? "Trazer Cliente do SCI2"
                    : "Cadastrar Novo Cliente"
                  : `Editar: ${selectedCliente?.nome}`}
              </SheetTitle>
              <SheetDescription>
                Configure os dados corporativos, módulos contratados e parametrize as solicitações autorizadas para este cliente.
              </SheetDescription>
            </SheetHeader>

            <form
              id="cliente-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* DADOS BÁSICOS */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="cliente-nome">Nome do Cliente</Label>
                  <Input
                    id="cliente-nome"
                    type="text"
                    placeholder="Ex.: Grupo Safra, Petrobras, Vale S/A..."
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </div>

                {/* Cor do Sistema */}
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-zinc-500" />
                    Cor do Sistema (Identidade Visual)
                  </Label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {CORES_PRESET.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setCorSistema(c.hex)}
                        title={c.nome}
                        className={cn(
                          "h-8 w-8 rounded-full border-2 transition-all cursor-pointer flex items-center justify-center",
                          corSistema === c.hex
                            ? "border-zinc-950 scale-110 dark:border-white shadow-xs"
                            : "border-transparent opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: c.hex }}
                      >
                        {corSistema === c.hex && (
                          <Check className="h-4 w-4 text-white drop-shadow-xs" />
                        )}
                      </button>
                    ))}
                    <div className="flex items-center gap-2 ml-2">
                      <input
                        type="color"
                        value={corSistema}
                        onChange={(e) => setCorSistema(e.target.value)}
                        className="h-8 w-8 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
                        title="Escolha uma cor personalizada"
                      />
                      <span className="font-mono text-xs uppercase text-zinc-500 dark:text-zinc-400">
                        {corSistema}
                      </span>
                    </div>
                  </div>
                </div>

                {/* UEN Responsável e Diretoria Responsável (automática) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cliente-uen" className="flex items-center gap-2">
                      <span>UEN Responsável</span>
                      {loadingUens && (
                        <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                      )}
                    </Label>
                    <SearchableSelect
                      id="cliente-uen"
                      value={uenResponsavelId}
                      onOpenChange={handleFetchUensOnOpen}
                      loading={loadingUens}
                      onValueChange={(val) => setUenResponsavelId(val || "")}
                      options={opcoesUens}
                      placeholder="Selecione uma UEN..."
                      searchPlaceholder="Buscar UEN..."
                      emptyMessage="Nenhuma UEN encontrada."
                      icon={Network}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Diretoria Responsável</Label>
                    <div className="flex h-10 w-full items-center rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      {uenSelecionadaInfo?.diretoriaNome || (
                        <span className="italic text-zinc-400">
                          Vinculada conforme a UEN
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* VÍNCULO COM SISTEMA SCI2 */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                      <Label className="text-sm font-semibold">
                        Vínculo com Sistema SCI2
                      </Label>
                      {Number.isInteger(sci2CliId) ? (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Vinculado (#{sci2CliId})
                        </span>
                      ) : (
                        <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400">
                          Não vinculado
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Busque e vincule este cliente ao cadastro correspondente no SCI2, ou selecione um cliente do SCI2 para importar.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loadingSci2 || !podeGerenciarClientes}
                    onClick={() =>
                      handleFetchSci2Clientes({
                        prefillSearch:
                          !sci2Loaded && !sci2Search && nome.trim()
                            ? nome.trim()
                            : undefined,
                      })
                    }
                    className="h-8 shrink-0 text-xs"
                  >
                    {loadingSci2 ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Buscando SCI2...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        {sci2Loaded ? "Atualizar lista SCI2" : "Buscar no SCI2"}
                      </>
                    )}
                  </Button>
                </div>

                {Number.isInteger(sci2CliId) && (
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <Tooltip
                        content={sci2CliNome || "Cliente SCI2"}
                        onlyWhenTruncated
                        hideFromScreenReader
                      >
                        <p className="font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                          {sci2CliNome || "Cliente SCI2"}
                        </p>
                      </Tooltip>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        sci2_cliId: <strong>{sci2CliId}</strong>
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!podeGerenciarClientes}
                      onClick={handleClearSci2Link}
                      className="h-7 px-2 text-xs text-red-600 hover:bg-red-500/10 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Desvincular
                    </Button>
                  </div>
                )}

                {sci2Loaded && (
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                        <Input
                          type="search"
                          value={sci2Search}
                          onChange={(e) => setSci2Search(e.target.value)}
                          placeholder="Buscar cliente no SCI2 por nome ou ID..."
                          className="h-8 pl-8 text-xs"
                        />
                      </div>
                      {nome.trim() && sci2Search !== nome.trim() && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setSci2Search(nome.trim())}
                          className="h-8 shrink-0 text-[11px]"
                        >
                          Buscar &ldquo;{nome.trim()}&rdquo;
                        </Button>
                      )}
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded-lg border border-zinc-200 bg-white divide-y divide-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:divide-zinc-800/80">
                      {sci2ClientesFiltrados.length === 0 ? (
                        <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                          Nenhum cliente encontrado no SCI2 para &ldquo;{sci2Search}&rdquo;.
                        </div>
                      ) : (
                        sci2ClientesFiltrados.map((item) => {
                          const isSelected = sci2CliId === item.value;
                          const vinculadoOutro = sci2VinculadosMap.get(item.value);
                          const outroClienteNome =
                            vinculadoOutro &&
                            vinculadoOutro.id !== selectedCliente?.id
                              ? vinculadoOutro.nome
                              : null;

                          return (
                            <button
                              key={item.value}
                              type="button"
                              disabled={!podeGerenciarClientes}
                              onClick={() => handleSelectSci2Cliente(item)}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer",
                                isSelected
                                  ? "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                                  : "hover:bg-zinc-100/80 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200"
                              )}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <Tooltip
                                    content={item.label}
                                    onlyWhenTruncated
                                    hideFromScreenReader
                                    className="min-w-0"
                                  >
                                    <span className="block font-medium truncate">
                                      {item.label}
                                    </span>
                                  </Tooltip>
                                  <span className="shrink-0 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                                    #{item.value}
                                  </span>
                                </div>
                                {outroClienteNome && (
                                  <Tooltip
                                    content={`Já vinculado a: ${outroClienteNome}`}
                                    onlyWhenTruncated
                                    hideFromScreenReader
                                  >
                                    <p className="text-[10px] text-amber-600 dark:text-amber-400 truncate">
                                      Já vinculado a: {outroClienteNome}
                                    </p>
                                  </Tooltip>
                                )}
                              </div>
                              {isSelected ? (
                                <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <span className="shrink-0 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                  Selecionar
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* TIMES DO CLIENTE */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Times do Cliente
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {times.length}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Cadastre os times/equipes deste cliente. Eles poderão ser selecionados nas solicitações permitidas abaixo.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder="Nome do time (ex.: Time Segurança, Operação Sul, DIPS...)"
                    value={novoTimeInput}
                    onChange={(e) => setNovoTimeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTime();
                      }
                    }}
                    className="h-9 text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!podeGerenciarClientes}
                    onClick={handleAddTime}
                    title={
                      !podeGerenciarClientes
                        ? "Sem permissão (gerenciar_clientes = true)"
                        : undefined
                    }
                    className={cn(
                      !podeGerenciarClientes &&
                        "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </Button>
                </div>

                {times.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {times.map((t, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-2xs dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        <Users className="h-3 w-3 text-zinc-400" />
                        <span>{t}</span>
                        <button
                          type="button"
                          disabled={!podeGerenciarClientes}
                          onClick={() => handleRemoveTime(t)}
                          className={cn(
                            "ml-1 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-red-500 dark:hover:bg-zinc-800",
                            !podeGerenciarClientes
                              ? "opacity-50 cursor-not-allowed pointer-events-auto"
                              : "cursor-pointer"
                          )}
                          title={
                            !podeGerenciarClientes
                              ? "Sem permissão (gerenciar_clientes = true)"
                              : "Remover"
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] italic text-zinc-400 pt-1">
                    Nenhum time cadastrado ainda.
                  </p>
                )}

                {/* VISIBILIDADE DE SOLICITAÇÕES ENTRE TIMES (Exibido apenas quando há mais de 1 time) */}
                {times.length > 1 && (
                  <div className="mt-3 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        <Eye className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Visibilidade de Solicitações entre Times</span>
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Configure quais times podem visualizar as solicitações abertas por outros times deste cliente. Cada time já visualiza as próprias solicitações por padrão.
                      </p>
                    </div>

                    <div className="space-y-2">
                      {times.map((timeOrigem) => {
                        const listaVisiveis = Array.isArray(
                          visibilidadeTimes[timeOrigem]
                        )
                          ? visibilidadeTimes[timeOrigem]
                          : [timeOrigem];

                        return (
                          <div
                            key={timeOrigem}
                            className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                <Users className="h-3.5 w-3.5 text-zinc-500" />
                                <span>Integrantes do time: {timeOrigem}</span>
                              </div>
                              <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                Vê solicitações de{" "}
                                <strong>{listaVisiveis.length}</strong> time(s)
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-zinc-500 mr-1">
                                Pode ver solicitações de:
                              </span>
                              {times.map((timeAlvo) => {
                                const isSelf = timeOrigem === timeAlvo;
                                const isSelected =
                                  isSelf || listaVisiveis.includes(timeAlvo);

                                return (
                                  <button
                                    key={timeAlvo}
                                    type="button"
                                    disabled={isSelf || !podeGerenciarClientes}
                                    onClick={() =>
                                      handleToggleVisibilidadeTime(
                                        timeOrigem,
                                        timeAlvo
                                      )
                                    }
                                    title={
                                      isSelf
                                        ? "O time sempre visualiza as próprias solicitações"
                                        : isSelected
                                        ? `Clique para remover a visibilidade sobre ${timeAlvo}`
                                        : `Clique para permitir que ${timeOrigem} veja solicitações de ${timeAlvo}`
                                    }
                                    className={cn(
                                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-all",
                                      isSelf
                                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 cursor-default"
                                        : !podeGerenciarClientes
                                        ? "opacity-60 cursor-not-allowed"
                                        : isSelected
                                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 cursor-pointer shadow-2xs"
                                        : "border-zinc-200 bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                                    )}
                                  >
                                    <Eye className="h-3 w-3" />
                                    <span>
                                      {timeAlvo}
                                      {isSelf ? " (Próprio)" : ""}
                                    </span>
                                    {isSelected && (
                                      <Check className="h-3 w-3 ml-0.5" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* MÓDULOS CONTRATADOS */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Módulos Contratados
                    </Label>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Selecione quais serviços e módulos estão ativos para este cliente.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {/* Dropdown Agrupado de Web Monitoramento */}
                  {(() => {
                    const webAtivos = WEBMONITORAMENTO_SUBMODULOS.filter(
                      (sub) => Boolean(modulosContratados[sub.chave]?.ativo)
                    );
                    const hasAnyWebAtivo = webAtivos.length > 0;

                    return (
                      <div ref={webDropdownRef} className="relative">
                        <button
                          type="button"
                          disabled={!podeGerenciarClientes}
                          aria-expanded={webDropdownOpen}
                          aria-controls="web-monitoramento-dropdown"
                          onClick={() => setWebDropdownOpen((prev) => !prev)}
                          title={
                            !podeGerenciarClientes
                              ? "Sem permissão (gerenciar_clientes = true)"
                              : undefined
                          }
                          className={cn(
                            "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60",
                            !podeGerenciarClientes
                              ? "opacity-60 cursor-not-allowed pointer-events-auto"
                              : "cursor-pointer",
                            hasAnyWebAtivo
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100 shadow-2xs"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                          )}
                        >
                          <div
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                              hasAnyWebAtivo
                                ? "border-emerald-500/30 bg-emerald-500 text-white"
                                : "border-zinc-300 bg-zinc-100 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
                            )}
                          >
                            <Globe className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <Tooltip
                              content="Web Monitoramento"
                              onlyWhenTruncated
                              hideFromScreenReader
                            >
                              <p className="font-semibold text-xs leading-snug truncate">
                                Web Monitoramento
                              </p>
                            </Tooltip>
                            <Tooltip
                              content={
                                hasAnyWebAtivo
                                  ? webAtivos.map((m) => m.nome).join(", ")
                                  : "Selecione os tipos de monitoramento"
                              }
                              onlyWhenTruncated
                              hideFromScreenReader
                            >
                              <p className="text-[11px] opacity-80 line-clamp-1 mt-0.5">
                                {hasAnyWebAtivo
                                  ? webAtivos.map((m) => m.nome).join(", ")
                                  : "Selecione os tipos de monitoramento"}
                              </p>
                            </Tooltip>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                            {hasAnyWebAtivo && (
                              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                                {webAtivos.length}
                              </span>
                            )}
                            <ChevronDown
                              className={cn(
                                "h-4 w-4 opacity-70 transition-transform duration-200",
                                webDropdownOpen && "rotate-180"
                              )}
                            />
                          </div>
                        </button>

                        <AnimatePresence>
                          {webDropdownOpen && (
                            <motion.div
                              id="web-monitoramento-dropdown"
                              initial={{ opacity: 0, y: -4, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: -4, scale: 0.98 }}
                              transition={{ duration: 0.14 }}
                              className="absolute left-0 top-full z-40 mt-1.5 w-full sm:w-[340px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
                            >
                              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                Tipos de Web Monitoramento
                              </div>
                              <div className="space-y-1">
                                {WEBMONITORAMENTO_SUBMODULOS.map((sub) => {
                                  const ativo = Boolean(
                                    modulosContratados[sub.chave]?.ativo
                                  );
                                  const SubIcon = sub.icone;

                                  return (
                                    <button
                                      key={sub.chave}
                                      type="button"
                                      role="checkbox"
                                      aria-checked={ativo}
                                      disabled={!podeGerenciarClientes}
                                      onClick={() =>
                                        handleToggleModulo(sub.chave)
                                      }
                                      className={cn(
                                        "flex w-full items-start gap-2.5 rounded-lg border p-2 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60",
                                        ativo
                                          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100"
                                          : "border-transparent hover:bg-zinc-100 text-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
                                      )}
                                    >
                                      <div
                                        className={cn(
                                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                                          ativo
                                            ? "border-emerald-500/30 bg-emerald-500 text-white"
                                            : "border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900"
                                        )}
                                      >
                                        <SubIcon className="h-3.5 w-3.5" />
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-xs leading-snug">
                                          {sub.nomeCompleto}
                                        </p>
                                        <Tooltip
                                          content={sub.descricao}
                                          onlyWhenTruncated
                                          hideFromScreenReader
                                        >
                                          <p className="text-[11px] opacity-75 line-clamp-1">
                                            {sub.descricao}
                                          </p>
                                        </Tooltip>
                                      </div>
                                      <div
                                        className={cn(
                                          "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                                          ativo
                                            ? "border-emerald-500 bg-emerald-500 text-white"
                                            : "border-zinc-300 dark:border-zinc-700"
                                        )}
                                      >
                                        {ativo && <Check className="h-3 w-3" />}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })()}

                  {MODULOS_DEFINICAO.map((mod) => {
                    const ativo = Boolean(modulosContratados[mod.chave]?.ativo);
                    const Icon = mod.icone;

                    return (
                      <button
                        key={mod.chave}
                        type="button"
                        disabled={!podeGerenciarClientes}
                        onClick={() => handleToggleModulo(mod.chave)}
                        title={
                          !podeGerenciarClientes
                            ? "Sem permissão (gerenciar_clientes = true)"
                            : undefined
                        }
                        className={cn(
                          "flex items-start gap-3 rounded-xl border p-3 text-left transition-all",
                          !podeGerenciarClientes
                            ? "opacity-60 cursor-not-allowed pointer-events-auto"
                            : "cursor-pointer",
                          ativo
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100 shadow-2xs"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                            ativo
                              ? "border-emerald-500/30 bg-emerald-500 text-white"
                              : "border-zinc-300 bg-zinc-100 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <Tooltip
                            content={mod.nome}
                            onlyWhenTruncated
                            hideFromScreenReader
                          >
                            <p className="font-semibold text-xs leading-snug truncate">
                              {mod.nome}
                            </p>
                          </Tooltip>
                          <Tooltip
                            content={mod.descricao}
                            onlyWhenTruncated
                            hideFromScreenReader
                          >
                            <p className="text-[11px] opacity-80 line-clamp-1 mt-0.5">
                              {mod.descricao}
                            </p>
                          </Tooltip>
                        </div>
                        <div
                          className={cn(
                            "h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5",
                            ativo
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-zinc-300 dark:border-zinc-700"
                          )}
                        >
                          {ativo && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TIPOS PERMITIDOS (SOLICITAÇÕES) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Tipos de Solicitações Permitidas
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {Object.keys(tiposPermitidos).length}
                    </span>
                    {loadingSolicitacoes && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Clique no seletor abaixo para buscar e vincular solicitações permitidas a este cliente, parametrizando SLA, valor, UEN e times autorizados.
                  </p>
                </div>

                {/* Select sob demanda para buscar solicitações apenas ao clicar */}
                <div className="pt-1">
                  <SearchableSelect
                    value=""
                    onOpenChange={handleFetchSolicitacoesOnOpen}
                    loading={loadingSolicitacoes}
                    onValueChange={(solicId) =>
                      handleAddSolicitacaoPermitida(solicId)
                    }
                    options={opcoesSolicitacoesParaAdicionar}
                    placeholder="Selecione uma solicitação para vincular..."
                    searchPlaceholder="Buscar modelo de solicitação..."
                    emptyMessage="Nenhuma solicitação disponível para adicionar."
                    disabled={!podeGerenciarClientes}
                    icon={Plus}
                  />
                </div>

                {Object.keys(tiposPermitidos).length === 0 ? (
                  <p className="text-xs italic text-zinc-400 py-2">
                    Nenhuma solicitação vinculada a este cliente ainda. Use o campo &ldquo;Selecione uma solicitação para vincular...&rdquo; acima para adicionar.
                  </p>
                ) : (
                  <div className="space-y-3 pt-1">
                    {Object.entries(tiposPermitidos).map(
                      ([solicId, config]) => {
                        const solicCatalogo = auxiliares.solicitacoes.find(
                          (s) => s.id === solicId
                        );
                        const nomeSolic =
                          solicCatalogo?.nome ||
                          config?.nome ||
                          `Solicitação (${solicId.slice(0, 6)})`;

                        return (
                          <div
                            key={solicId}
                            className="rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-950 shadow-xs transition-all"
                          >
                            {/* Topo do Card de Solicitação Vinculada */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>{nomeSolic}</span>
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                  Permitida
                                </span>
                                <button
                                  type="button"
                                  disabled={!podeGerenciarClientes}
                                  onClick={() =>
                                    handleRemoveSolicitacaoPermitida(solicId)
                                  }
                                  title="Remover esta solicitação do cliente"
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Campos de SLA, Valor, UEN e Times */}
                            <div className="mt-3.5 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-3 text-xs">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {/* SLA Customizado */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    SLA (horas)
                                  </Label>
                                  <div className="relative">
                                    <Clock className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                                    <Input
                                      type="number"
                                      min={0}
                                      value={config?.sla ?? 24}
                                      onChange={(e) =>
                                        handleUpdateTipoPermitido(
                                          solicId,
                                          "sla",
                                          parseInt(e.target.value, 10) || 0
                                        )
                                      }
                                      className="h-8 pl-8 text-xs"
                                    />
                                  </div>
                                </div>

                                {/* Valor Customizado */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    Valor (R$)
                                  </Label>
                                  <div className="relative">
                                    <Coins className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                                    <Input
                                      type="number"
                                      min={0}
                                      value={config?.valor ?? 0}
                                      onChange={(e) =>
                                        handleUpdateTipoPermitido(
                                          solicId,
                                          "valor",
                                          parseInt(e.target.value, 10) || 0
                                        )
                                      }
                                      className="h-8 pl-8 text-xs"
                                    />
                                  </div>
                                </div>

                                {/* UEN Selecionável sob demanda */}
                                <div className="space-y-1">
                                  <Label className="text-[11px] text-zinc-500">
                                    UEN Responsável
                                  </Label>
                                  <SearchableSelect
                                    value={config?.uenId || ""}
                                    onOpenChange={handleFetchUensOnOpen}
                                    loading={loadingUens}
                                    onValueChange={(val) =>
                                      handleUpdateTipoPermitido(
                                        solicId,
                                        "uenId",
                                        val || ""
                                      )
                                    }
                                    options={opcoesUens}
                                    placeholder="Selecione uma UEN..."
                                    searchPlaceholder="Buscar UEN..."
                                    emptyMessage="Nenhuma UEN encontrada."
                                    className="h-8 text-xs px-2.5"
                                  />
                                </div>
                              </div>

                              {/* Times do Cliente Selecionáveis para esta Solicitação */}
                              <div className="space-y-1.5 pt-1">
                                <Label className="text-[11px] text-zinc-500">
                                  Times Autorizados a Abrir esta Solicitação
                                </Label>
                                {times.length === 0 ? (
                                  <p className="text-[11px] italic text-zinc-400">
                                    Adicione times no bloco &ldquo;Times do Cliente&rdquo; acima para selecioná-los aqui.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {times.map((timeNome) => {
                                      const isSelected =
                                        Array.isArray(config?.times) &&
                                        config.times.includes(timeNome);

                                      return (
                                        <button
                                          key={timeNome}
                                          type="button"
                                          disabled={!podeGerenciarClientes}
                                          onClick={() =>
                                            handleToggleTimeInTipoPermitido(
                                              solicId,
                                              timeNome
                                            )
                                          }
                                          title={
                                            !podeGerenciarClientes
                                              ? "Sem permissão (gerenciar_clientes = true)"
                                              : undefined
                                          }
                                          className={cn(
                                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all",
                                            !podeGerenciarClientes
                                              ? "opacity-60 cursor-not-allowed pointer-events-auto"
                                              : "cursor-pointer",
                                            isSelected
                                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                                              : "border-zinc-200 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                                          )}
                                        >
                                          <Users className="h-3 w-3" />
                                          <span>{timeNome}</span>
                                          {isSelected && (
                                            <Check className="h-3 w-3 ml-0.5" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                )}
              </div>
            </form>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="cliente-sheet-form"
              disabled={submitting || !podeGerenciarClientes}
              title={
                !podeGerenciarClientes
                  ? "Sem permissão para salvar alterações de clientes (gerenciar_clientes = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarClientes &&
                  "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
              )}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : sheetMode === "create" ? (
                <>
                  <Plus className="h-4 w-4" />
                  Cadastrar Cliente
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

