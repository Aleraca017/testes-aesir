"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  CalendarRange,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  Eye,
  Check,
  X,
  Clock,
  Laptop,
  Users,
  Building,
  Calendar,
  Layers,
  UserCheck,
  CalendarDays,
  History,
  CheckCircle2,
  ArrowLeftRight,
} from "lucide-react";
import { extractTrocaComUids } from "@/lib/escalas-utils";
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

const DIAS_SEMANA = [
  { id: "seg", label: "Seg", full: "Segunda-feira" },
  { id: "ter", label: "Ter", full: "Terça-feira" },
  { id: "qua", label: "Qua", full: "Quarta-feira" },
  { id: "qui", label: "Qui", full: "Quinta-feira" },
  { id: "sex", label: "Sex", full: "Sexta-feira" },
  { id: "sab", label: "Sáb", full: "Sábado" },
  { id: "dom", label: "Dom", full: "Domingo" },
];

function formatarDataHora(isoString) {
  if (!isoString) return "-";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

function formatarDataApenas(dateVal) {
  if (!dateVal) return "-";
  try {
    if (typeof dateVal === "string") {
      if (dateVal.includes("T")) {
        const parts = dateVal.split("T")[0].split("-");
        if (parts.length === 3) {
          return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
      }
      const parts = dateVal.split("-");
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
    }
    const d = new Date(dateVal);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString("pt-BR");
    }
    return String(dateVal);
  } catch {
    return String(dateVal);
  }
}

function toDateInputValue(val) {
  if (!val) return "";
  try {
    if (typeof val === "string") {
      if (val.length === 10 && val.includes("-")) return val;
      if (val.includes("T")) return val.split("T")[0];
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return "";
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return "";
  }
}

function getHojeStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function isDataFutura(dateVal) {
  if (!dateVal) return false;
  try {
    const iso =
      typeof dateVal === "string" && !dateVal.includes("T")
        ? `${dateVal}T23:59:59`
        : dateVal;
    const d = new Date(iso);
    return !isNaN(d.getTime()) && d.getTime() > Date.now();
  } catch {
    return false;
  }
}

export default function GerenciaEscalasPage() {
  const { apiFetch } = useApiAuth();
  const [escalas, setEscalas] = useState([]);
  const [diretorias, setDiretorias] = useState([]);
  const [usuariosDisponiveis, setUsuariosDisponiveis] = useState([]);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);

  // Filtros
  const [searchQuery, setSearchQuery] = useState("");
  const [filtroDiretoria, setFiltroDiretoria] = useState("todas");
  const [filtroTipo, setFiltroTipo] = useState("todos"); // "todos" | "5x2" | "12x36"
  const [deletingId, setDeletingId] = useState(null);

  // Sheet de Cadastro / Edição
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedEscala, setSelectedEscala] = useState(null);

  // Sheet de Detalhes
  const [detailOpen, setDetailOpen] = useState(false);
  const [escalaDetalhe, setEscalaDetalhe] = useState(null);

  // Formulário da Escala
  const [nome, setNome] = useState("");
  const [diretoriaId, setDiretoriaId] = useState("");
  const [tipo, setTipo] = useState("5x2"); // "5x2" | "12x36"
  const [dataInicio, setDataInicio] = useState("");
  const [diasHomeOffice, setDiasHomeOffice] = useState([]);
  const [entrada, setEntrada] = useState("08:00");
  const [saida, setSaida] = useState("17:00");
  const [usuariosSelecionados, setUsuariosSelecionados] = useState([]); // array de UIDs
  const [usuariosVinculos, setUsuariosVinculos] = useState({}); // { [uid]: { dataInicioVinculo: string, dataFimVinculo: string } }
  const [trocaComPorUsuario, setTrocaComPorUsuario] = useState({}); // { [uid]: string[] }
  const [buscaUsuarioForm, setBuscaUsuarioForm] = useState("");
  const [buscaTrocaColega, setBuscaTrocaColega] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const podeGerenciarEscalas = Boolean(minhasPermissoes?.gerenciar_escalas);

  const carregarDados = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const response = await apiFetch("/api/gerencia/escalas", {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar escalas", {
          description: data.error || "Não foi possível carregar os registros.",
        });
        return;
      }

      setEscalas(data.escalas || []);
      setDiretorias(data.diretorias || []);
      setUsuariosDisponiveis(data.usuarios || []);
      setMinhasPermissoes(data.minhasPermissoes || {});
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível consultar as escalas.",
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
        const response = await apiFetch("/api/gerencia/escalas", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (!isMounted) return;

        if (!response.ok) {
          toast.error("Erro ao carregar escalas", {
            description: data.error || "Não foi possível carregar os registros.",
          });
          setLoadingList(false);
          return;
        }

        setEscalas(data.escalas || []);
        setDiretorias(data.diretorias || []);
        setUsuariosDisponiveis(data.usuarios || []);
        setMinhasPermissoes(data.minhasPermissoes || {});
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar as escalas.",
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

  // Selecionar Tipo de Escala (12x36 não contempla Home Office)
  const handleSelectTipo = (novoTipo) => {
    setTipo(novoTipo);
    if (novoTipo === "12x36") {
      setDiasHomeOffice([]);
    }
  };

  // Abrir Sheet para Criar
  const handleOpenCreateSheet = () => {
    if (!podeGerenciarEscalas) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para cadastrar escalas (gerenciar_escalas = true).",
      });
      return;
    }

    setSheetMode("create");
    setSelectedEscala(null);
    setNome("");
    setDiretoriaId(diretorias[0]?.id || "");
    setTipo("5x2");
    setDataInicio("");
    setDiasHomeOffice([]);
    setEntrada("08:00");
    setSaida("17:00");
    setUsuariosSelecionados([]);
    setUsuariosVinculos({});
    setTrocaComPorUsuario({});
    setBuscaUsuarioForm("");
    setBuscaTrocaColega("");
    setSheetOpen(true);
  };

  // Abrir Sheet para Editar
  const handleOpenEditSheet = (esc) => {
    if (!podeGerenciarEscalas) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para editar escalas (gerenciar_escalas = true).",
      });
      return;
    }

    setSheetMode("edit");
    setSelectedEscala(esc);
    setNome(esc.nome || "");
    setDiretoriaId(esc.diretoriaId || diretorias[0]?.id || "");
    setTipo(esc.tipo || "5x2");
    setDataInicio(esc.dataInicio || "");
    setDiasHomeOffice(
      esc.tipo === "12x36"
        ? []
        : Array.isArray(esc.diasHomeOffice)
        ? [...esc.diasHomeOffice]
        : []
    );
    setEntrada(esc.entrada || "08:00");
    setSaida(esc.saida || "17:00");

    const hojeStr = getHojeStr();
    const vincMap = {};

    // Popula histórico de vínculos para carregar datas de início e término
    if (Array.isArray(esc.vinculos)) {
      for (const v of esc.vinculos) {
        if (v.uid) {
          vincMap[v.uid] = {
            dataInicioVinculo: toDateInputValue(v.dataInicioVinculo) || hojeStr,
            dataFimVinculo: toDateInputValue(v.dataFimVinculo) || "",
          };
        }
      }
    }

    const uidsAtivos = Array.isArray(esc.usuarios) ? esc.usuarios : [];
    const uidsAtivosSet = new Set(uidsAtivos);
    const trocaInicial = {};

    uidsAtivos.forEach((uid) => {
      if (!vincMap[uid]) {
        vincMap[uid] = {
          dataInicioVinculo: hojeStr,
          dataFimVinculo: "",
        };
      }
      const uObj = usuariosDisponiveis.find((usr) => usr.uid === uid);
      trocaInicial[uid] = extractTrocaComUids(uObj?.trocaCom, uid).filter(
        (cid) => !uidsAtivosSet.has(cid)
      );
    });

    setUsuariosSelecionados(uidsAtivos);
    setUsuariosVinculos(vincMap);
    setTrocaComPorUsuario(trocaInicial);
    setBuscaUsuarioForm("");
    setBuscaTrocaColega("");
    setSheetOpen(true);
  };

  // Abrir Sheet de Detalhes
  const handleOpenDetailSheet = (esc) => {
    setEscalaDetalhe(esc);
    setDetailOpen(true);
  };

  // Alternar Dia de Home Office (12x36 não tem HO)
  const handleToggleDiaHO = (diaId) => {
    if (!podeGerenciarEscalas || tipo === "12x36") return;
    setDiasHomeOffice((prev) => {
      if (prev.includes(diaId)) {
        return prev.filter((d) => d !== diaId);
      }
      return [...prev, diaId];
    });
  };

  // Alternar Usuário na Escala
  const handleToggleUsuario = (uid) => {
    if (!podeGerenciarEscalas) return;

    const jaSelecionado = usuariosSelecionados.includes(uid);
    if (!jaSelecionado) {
      const outra = escalas.find(
        (esc) =>
          (!selectedEscala?.id || esc.id !== selectedEscala.id) &&
          Array.isArray(esc.usuarios) &&
          esc.usuarios.includes(uid)
      );
      if (outra) {
        const uObj = usuariosDisponiveis.find((usr) => usr.uid === uid);
        toast.warning("Colaborador já vinculado a outra escala", {
          description: `${
            uObj?.nome || "Este usuário"
          } já está ativo na escala "${outra.nome}" (${
            outra.tipo
          }). Remova-o da escala anterior antes de vincular aqui.`,
        });
        return;
      }
    }

    const hojeStr = getHojeStr();

    setUsuariosSelecionados((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      const nextSelected = [...prev, uid];
      const nextSelectedSet = new Set(nextSelected);

      setUsuariosVinculos((vMap) => ({
        ...vMap,
        [uid]: vMap[uid] || {
          dataInicioVinculo: hojeStr,
          dataFimVinculo: "",
        },
      }));

      setTrocaComPorUsuario((prevTroca) => {
        const updated = {};
        for (const [key, lista] of Object.entries(prevTroca)) {
          updated[key] = (Array.isArray(lista) ? lista : []).filter(
            (cid) => cid !== uid
          );
        }
        if (!updated[uid]) {
          const uObj = usuariosDisponiveis.find((usr) => usr.uid === uid);
          updated[uid] = extractTrocaComUids(uObj?.trocaCom, uid).filter(
            (cid) => !nextSelectedSet.has(cid)
          );
        }
        return updated;
      });

      return nextSelected;
    });
  };

  // Alternar colega permitido no trocaCom de um colaborador da escala 12x36
  const handleToggleTrocaCom = (userUid, colegaUid) => {
    if (!podeGerenciarEscalas) return;
    setTrocaComPorUsuario((prev) => {
      const atual = Array.isArray(prev[userUid]) ? prev[userUid] : [];
      const existe = atual.includes(colegaUid);
      return {
        ...prev,
        [userUid]: existe
          ? atual.filter((id) => id !== colegaUid)
          : [...atual, colegaUid],
      };
    });
  };

  const handleToggleTodosTrocaCom = (userUid, colegaUids, selecionar) => {
    if (!podeGerenciarEscalas) return;
    setTrocaComPorUsuario((prev) => {
      const atual = new Set(Array.isArray(prev[userUid]) ? prev[userUid] : []);
      for (const cid of colegaUids) {
        if (selecionar) atual.add(cid);
        else atual.delete(cid);
      }
      return {
        ...prev,
        [userUid]: Array.from(atual),
      };
    });
  };

  // Atualizar Datas de Vínculo do Usuário (início e término futuro/opcional)
  const handleUpdateUsuarioVinculo = (uid, field, value) => {
    setUsuariosVinculos((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] || {
          dataInicioVinculo: getHojeStr(),
          dataFimVinculo: "",
        }),
        [field]: value,
      },
    }));
  };

  // Submissão do Formulário
  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    if (!podeGerenciarEscalas) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para salvar escalas (gerenciar_escalas = true).",
      });
      return;
    }

    if (!nome.trim()) {
      toast.warning("Nome obrigatório", {
        description: "Informe o nome da escala.",
      });
      return;
    }

    if (!diretoriaId) {
      toast.warning("Diretoria obrigatória", {
        description: "Selecione a diretoria da escala.",
      });
      return;
    }

    if (tipo === "12x36" && !dataInicio) {
      toast.warning("Data de início obrigatória", {
        description:
          "Para escalas 12x36, informe a data inicial para a alternância de plantões.",
      });
      return;
    }

    setSubmitting(true);

    const hojeStr = getHojeStr();
    const vinculosPayload = usuariosSelecionados.map((uid) => ({
      uid,
      dataInicioVinculo:
        usuariosVinculos[uid]?.dataInicioVinculo || hojeStr,
      dataFimVinculo: usuariosVinculos[uid]?.dataFimVinculo || null,
    }));

    const payload = {
      nome: nome.trim(),
      diretoriaId,
      tipo,
      dataInicio: tipo === "12x36" ? dataInicio : null,
      diasHomeOffice: tipo === "12x36" ? [] : diasHomeOffice,
      entrada: entrada.trim(),
      saida: saida.trim(),
      usuarios: usuariosSelecionados,
      vinculos: vinculosPayload,
      ...(tipo === "12x36" ? { trocaComPorUsuario } : {}),
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/escalas", {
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

        toast.success("Escala cadastrada com sucesso", {
          description: `${data.escala.nome} registrada.`,
        });

        carregarDados({ silent: true });
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedEscala) {
        const response = await apiFetch("/api/gerencia/escalas", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedEscala.id,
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

        toast.success("Escala atualizada", {
          description: `Configurações de ${nome} salvas com sucesso.`,
        });

        carregarDados({ silent: true });
        setSheetOpen(false);
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao comunicar com o servidor de escalas.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Excluir Escala
  const handleDelete = async (esc) => {
    if (!podeGerenciarEscalas) {
      toast.error("Ação não permitida", {
        description:
          "Você não possui permissão para excluir escalas (gerenciar_escalas = true).",
      });
      return;
    }

    setDeletingId(esc.id);
    try {
      const response = await apiFetch("/api/gerencia/escalas", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: esc.id }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao remover", {
          description: data.error || "Tente novamente em instantes.",
        });
        setDeletingId(null);
        return;
      }

      setEscalas((prev) => prev.filter((item) => item.id !== esc.id));
      toast.info("Escala removida", {
        description: `${esc.nome} foi excluída.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível concluir a exclusão.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Filtragem das escalas para exibição
  const escalasFiltradas = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();

    return escalas.filter((esc) => {
      // Filtro de Diretoria
      if (filtroDiretoria !== "todas" && esc.diretoriaId !== filtroDiretoria) {
        return false;
      }

      // Filtro de Tipo
      if (filtroTipo !== "todos" && esc.tipo !== filtroTipo) {
        return false;
      }

      // Busca por texto (nome da escala, diretoria ou usuário que está nela)
      if (!termo) return true;

      const matchNome = esc.nome?.toLowerCase().includes(termo);
      const matchDir = esc.diretoria?.toLowerCase().includes(termo);
      const matchHorario =
        esc.entrada?.includes(termo) || esc.saida?.includes(termo);
      const matchUsuario = esc.usuariosDetalhes?.some(
        (u) =>
          u.nome?.toLowerCase().includes(termo) ||
          u.email?.toLowerCase().includes(termo) ||
          u.cargo?.toLowerCase().includes(termo)
      );

      return matchNome || matchDir || matchHorario || matchUsuario;
    });
  }, [escalas, searchQuery, filtroDiretoria, filtroTipo]);

  // Lista de opções para SearchableSelect de Diretorias
  const opcoesDiretorias = useMemo(() => {
    return diretorias.map((d) => ({
      value: d.id,
      label: d.nome,
    }));
  }, [diretorias]);

  // Usuários filtrados para seleção no formulário
  const usuariosFormFiltrados = useMemo(() => {
    const termo = buscaUsuarioForm.toLowerCase().trim();
    return usuariosDisponiveis.filter((u) => {
      if (!termo) return true;
      return (
        u.nome?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo)
      );
    });
  }, [usuariosDisponiveis, buscaUsuarioForm]);

  // Mapa de outras escalas ativas por UID (para exibir referência de escala de colegas)
  const escalasPorUsuarioMap = useMemo(() => {
    const map = new Map();
    for (const esc of escalas) {
      if (selectedEscala?.id && esc.id === selectedEscala.id) continue;
      if (!Array.isArray(esc.usuarios)) continue;
      for (const uid of esc.usuarios) {
        if (!map.has(uid)) map.set(uid, []);
        map.get(uid).push({ id: esc.id, nome: esc.nome, tipo: esc.tipo });
      }
    }
    return map;
  }, [escalas, selectedEscala]);

  // Colegas elegíveis para troca de folga (mesma diretoria e fora da escala atual)
  const colegasElegiveisTroca = useMemo(() => {
    const dirSelecionada = diretorias.find((d) => d.id === diretoriaId);
    const alvoDirNome = (dirSelecionada?.nome || "").trim().toLowerCase();
    const selecionadosSet = new Set(usuariosSelecionados);

    return usuariosDisponiveis.filter((u) => {
      if (selecionadosSet.has(u.uid)) return false;

      const uDirNome = (u.diretoriaNome || u.diretoria || "")
        .trim()
        .toLowerCase();
      const mesmaDiretoria =
        (diretoriaId && u.diretoriaId === diretoriaId) ||
        (alvoDirNome && uDirNome === alvoDirNome);

      return Boolean(mesmaDiretoria);
    });
  }, [usuariosDisponiveis, usuariosSelecionados, diretorias, diretoriaId]);

  const colegasElegiveisTrocaFiltrados = useMemo(() => {
    const termo = buscaTrocaColega.toLowerCase().trim();
    if (!termo) return colegasElegiveisTroca;
    return colegasElegiveisTroca.filter(
      (u) =>
        u.nome?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo)
    );
  }, [colegasElegiveisTroca, buscaTrocaColega]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="escalas-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Operação & Pessoas</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <CalendarRange className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Configuração de Escalas
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Estruture escalas 5x2 e 12x36, horários de entrada/saída, dias de Home Office e vincule colaboradores às equipes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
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
            data-tour="escalas-nova"
            disabled={!podeGerenciarEscalas}
            onClick={handleOpenCreateSheet}
            title={
              !podeGerenciarEscalas
                ? "Sem permissão para cadastrar escalas (gerenciar_escalas = true)"
                : "Cadastrar nova escala"
            }
            className={cn(
              !podeGerenciarEscalas &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <Plus className="h-4 w-4" />
            Cadastrar Escala
          </Button>
        </div>
      </motion.div>

      {/* Barra de Filtros e Busca */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div data-tour="escalas-filtros" className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                {/* Busca de usuários ou escala */}
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Buscar por escala, diretoria ou usuário..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>

                {/* Filtro de Diretoria */}
                <div className="w-full sm:w-56">
                  <select
                    value={filtroDiretoria}
                    onChange={(e) => setFiltroDiretoria(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-zinc-200 bg-white px-3 py-1 text-xs text-zinc-800 shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
                  >
                    <option value="todas">Todas as Diretorias</option>
                    {diretorias.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Filtro de Tipo */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFiltroTipo("todos")}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0",
                      filtroTipo === "todos"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    )}
                  >
                    Todas ({escalas.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroTipo("5x2")}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0",
                      filtroTipo === "5x2"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    )}
                  >
                    5x2
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltroTipo("12x36")}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0",
                      filtroTipo === "12x36"
                        ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    )}
                  >
                    12x36
                  </button>
                </div>
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{escalasFiltradas.length}</strong> escala(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando escalas cadastradas...</span>
              </div>
            ) : escalasFiltradas.length === 0 ? (
              <div data-tour="escalas-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <CalendarRange className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhuma escala encontrada
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Cadastre uma escala para gerenciar horários e plantões de colaboradores.
                </p>
              </div>
            ) : (
              <div data-tour="escalas-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/4">Escala</TableHead>
                      <TableHead className="w-28">Tipo</TableHead>
                      <TableHead className="w-32">Horário</TableHead>
                      <TableHead>Home Office</TableHead>
                      <TableHead className="w-36">Usuários Ativos</TableHead>
                      <TableHead className="text-right w-36">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {escalasFiltradas.map((esc) => {
                      const isDeleting = deletingId === esc.id;
                      const qtdUsuarios = esc.usuarios?.length || 0;

                      return (
                        <TableRow key={esc.id}>
                          {/* Nome e Diretoria */}
                          <TableCell className="align-top font-semibold text-zinc-900 dark:text-zinc-100">
                            <div className="space-y-0.5">
                              <p className="text-sm">{esc.nome}</p>
                              <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                                <Building className="h-3 w-3 text-zinc-400" />
                                {esc.diretoria}
                              </p>
                            </div>
                          </TableCell>

                          {/* Tipo (5x2 ou 12x36 com data de início) */}
                          <TableCell className="align-top text-xs">
                            <div className="space-y-1">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded-md border px-2 py-0.5 font-bold font-mono text-[11px]",
                                  esc.tipo === "12x36"
                                    ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400"
                                    : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400"
                                )}
                              >
                                {esc.tipo}
                              </span>
                              {esc.tipo === "12x36" && esc.dataInicio && (
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                                  <CalendarDays className="h-3 w-3 text-zinc-400" />
                                  Início: {formatarDataApenas(esc.dataInicio)}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Horário */}
                          <TableCell className="align-top text-xs font-mono text-zinc-800 dark:text-zinc-200">
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-900">
                              <Clock className="h-3.5 w-3.5 text-zinc-400" />
                              <span>{esc.entrada || "--:--"}</span>
                              <span className="text-zinc-400">&rarr;</span>
                              <span>{esc.saida || "--:--"}</span>
                            </div>
                          </TableCell>

                          {/* Home Office */}
                          <TableCell className="align-top text-xs">
                            {esc.tipo === "12x36" ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-400">
                                Não aplicável (Presencial)
                              </span>
                            ) : esc.diasHomeOffice?.length === 0 ? (
                              <span className="italic text-zinc-400 text-[11px]">
                                Nenhum dia de HO
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {esc.diasHomeOffice?.map((dia) => {
                                  const dInfo =
                                    DIAS_SEMANA.find((d) => d.id === dia) || {
                                      label: dia,
                                    };
                                  return (
                                    <span
                                      key={dia}
                                      className="inline-flex items-center gap-1 rounded-md border border-purple-500/20 bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-400"
                                      title={dInfo.full}
                                    >
                                      <Laptop className="h-2.5 w-2.5" />
                                      {dInfo.label}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </TableCell>

                          {/* Usuários Ativos */}
                          <TableCell className="align-top text-xs">
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                                <Users className="h-3 w-3 text-zinc-500" />
                                {qtdUsuarios} usuário(s)
                              </span>
                              {qtdUsuarios > 0 && (
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-48">
                                  {esc.usuariosDetalhes
                                    ?.map((u) => u.nome.split(" ")[0])
                                    .join(", ")}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {/* Ver Detalhes */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenDetailSheet(esc)}
                                title="Ver detalhes completos da escala"
                                className="h-8 px-2.5 text-xs"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>

                              {/* Editar */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeGerenciarEscalas}
                                onClick={() => handleOpenEditSheet(esc)}
                                title={
                                  !podeGerenciarEscalas
                                    ? "Sem permissão para editar escalas (gerenciar_escalas = true)"
                                    : "Editar escala"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarEscalas &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              {/* Excluir */}
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isDeleting || !podeGerenciarEscalas}
                                onClick={() => handleDelete(esc)}
                                title={
                                  !podeGerenciarEscalas
                                    ? "Sem permissão para excluir escalas (gerenciar_escalas = true)"
                                    : "Excluir escala"
                                }
                                className={cn(
                                  "h-8 px-2.5 text-xs",
                                  !podeGerenciarEscalas &&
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

      {/* Sheet de Criação / Edição (lg:w-1/2) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <CalendarRange className="h-3.5 w-3.5" />
                {sheetMode === "create" ? "Nova Escala" : "Edição de Escala"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Escala de Trabalho"
                  : `Editar Escala: ${selectedEscala?.nome}`}
              </SheetTitle>
              <SheetDescription>
                Configure a diretoria, o modelo de jornada (5x2 ou 12x36), horários, dias de Home Office e aloque colaboradores.
              </SheetDescription>
            </SheetHeader>

            <form
              id="escala-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* DADOS BÁSICOS */}
              <div className="space-y-4">
                {/* Nome da Escala */}
                <div className="space-y-2">
                  <Label htmlFor="escala-nome">Nome da Escala</Label>
                  <Input
                    id="escala-nome"
                    type="text"
                    placeholder="Ex.: Plantão Alfa 12x36, Operação Padrão 5x2..."
                    value={nome}
                    required
                    onChange={(e) => setNome(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                {/* Diretoria */}
                <div className="space-y-2">
                  <Label htmlFor="escala-diretoria">Diretoria</Label>
                  <SearchableSelect
                    id="escala-diretoria"
                    value={diretoriaId}
                    onValueChange={(val) => setDiretoriaId(val || "")}
                    options={opcoesDiretorias}
                    placeholder="Selecione a diretoria..."
                    searchPlaceholder="Buscar diretoria..."
                    emptyMessage="Nenhuma diretoria encontrada."
                    icon={Building}
                  />
                </div>

                {/* Tipo de Escala (5x2 vs 12x36) */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Tipo de Escala</Label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectTipo("5x2")}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer",
                        tipo === "5x2"
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <span className="font-bold text-xs">Jornada 5x2</span>
                      <span className="text-[11px] opacity-80 mt-0.5">
                        5 dias úteis de trabalho por 2 de descanso semanal.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectTipo("12x36")}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer",
                        tipo === "12x36"
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      <span className="font-bold text-xs">Plantão 12x36</span>
                      <span className="text-[11px] opacity-80 mt-0.5">
                        12 horas de trabalho com 36 horas ininterruptas de folga.
                      </span>
                    </button>
                  </div>
                </div>

                {/* Data de Início (obrigatório se 12x36) */}
                {tipo === "12x36" && (
                  <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 dark:border-amber-500/20 dark:bg-amber-500/10">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                      <Label
                        htmlFor="escala-datainicio"
                        className="text-xs font-semibold text-amber-900 dark:text-amber-200"
                      >
                        Data de Início da Escala 12x36
                      </Label>
                    </div>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-tight">
                      Data base para alternar dia de trabalho e folga na escala 12x36.
                    </p>
                    <Input
                      id="escala-datainicio"
                      type="date"
                      value={dataInicio}
                      required={tipo === "12x36"}
                      onChange={(e) => setDataInicio(e.target.value)}
                      className="h-9 text-xs bg-white dark:bg-zinc-950"
                    />
                  </div>
                )}

                {/* Horários de Entrada e Saída */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="escala-entrada" className="text-xs flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />
                      Horário de Entrada
                    </Label>
                    <Input
                      id="escala-entrada"
                      type="time"
                      value={entrada}
                      required
                      onChange={(e) => setEntrada(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="escala-saida" className="text-xs flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />
                      Horário de Saída
                    </Label>
                    <Input
                      id="escala-saida"
                      type="time"
                      value={saida}
                      required
                      onChange={(e) => setSaida(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* DIAS DE HOME OFFICE (Desabilitado / Não contemplado no 12x36) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Laptop className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                    <Label className="text-sm font-semibold">
                      Dias de Home Office
                    </Label>
                    {tipo === "12x36" ? (
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                        Não aplicável
                      </span>
                    ) : (
                      <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[11px] font-bold text-purple-700 dark:text-purple-400">
                        {diasHomeOffice.length} dia(s)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {tipo === "12x36"
                      ? "Escalas no modelo 12x36 não contemplam regime de Home Office (presencial obrigatório)."
                      : "Selecione quais dias da semana são autorizados para regime remoto (Home Office)."}
                  </p>
                </div>

                {tipo === "12x36" ? (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                    <p className="font-semibold">Plantão Exclusivamente Presencial</p>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      A escala 12x36 exige presença in loco nos dias de escala e não possui concessão de Home Office.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {DIAS_SEMANA.map((d) => {
                      const isSelected = diasHomeOffice.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleToggleDiaHO(d.id)}
                          className={cn(
                            "flex h-9 w-12 items-center justify-center rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                            isSelected
                              ? "border-purple-600 bg-purple-600 text-white dark:border-purple-500 dark:bg-purple-500 shadow-2xs"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          )}
                          title={d.full}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* USUÁRIOS VINCULADOS À ESCALA */}
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Usuários na Escala
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {usuariosSelecionados.length} selecionado(s)
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Selecione os colaboradores e configure individualmente as datas de início e término do vínculo na escala.
                  </p>
                </div>

                {/* Busca rápida de usuários */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Filtrar colaboradores por nome ou cargo..."
                    value={buscaUsuarioForm}
                    onChange={(e) => setBuscaUsuarioForm(e.target.value)}
                    className="pl-8 h-8 text-xs bg-white dark:bg-zinc-950"
                  />
                </div>

                {/* Lista com Checkboxes */}
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1 pt-1">
                  {usuariosFormFiltrados.length === 0 ? (
                    <p className="text-xs italic text-zinc-400 py-3 text-center">
                      Nenhum colaborador encontrado com o termo pesquisado.
                    </p>
                  ) : (
                    usuariosFormFiltrados.map((u) => {
                      const isSelected = usuariosSelecionados.includes(u.uid);
                      const outraEscala =
                        escalasPorUsuarioMap.get(u.uid)?.[0] || null;
                      const bloqueadoPorOutraEscala = Boolean(
                        outraEscala && !isSelected
                      );

                      return (
                        <div
                          key={u.uid}
                          onClick={() => handleToggleUsuario(u.uid)}
                          title={
                            bloqueadoPorOutraEscala
                              ? `Já vinculado à escala "${outraEscala.nome}" (${outraEscala.tipo})`
                              : undefined
                          }
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs transition-all select-none",
                            bloqueadoPorOutraEscala
                              ? "border-zinc-200/80 bg-zinc-100/70 opacity-65 cursor-not-allowed dark:border-zinc-800/80 dark:bg-zinc-900/60"
                              : isSelected
                              ? "border-zinc-900 bg-zinc-900/5 cursor-pointer dark:border-zinc-200 dark:bg-zinc-100/10"
                              : "border-zinc-200 bg-white hover:bg-zinc-100 cursor-pointer dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={bloqueadoPorOutraEscala}
                              onChange={() => handleToggleUsuario(u.uid)}
                              onClick={(e) => e.stopPropagation()}
                              className={cn(
                                "h-4 w-4 rounded accent-zinc-900 dark:accent-zinc-100 shrink-0",
                                bloqueadoPorOutraEscala
                                  ? "cursor-not-allowed"
                                  : "cursor-pointer"
                              )}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {u.nome}
                              </p>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {u.cargo || u.email || "Sem cargo"}
                              </p>
                            </div>
                          </div>

                          {isSelected ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              <Check className="h-3 w-3" />
                              Selecionado
                            </span>
                          ) : bloqueadoPorOutraEscala ? (
                            <span className="inline-flex max-w-[180px] items-center rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300 shrink-0 truncate">
                              Em: {outraEscala.nome}
                            </span>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Período de Vínculo dos Colaboradores Selecionados */}
                {usuariosSelecionados.length > 0 && (
                  <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="space-y-0.5">
                      <Label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <CalendarRange className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
                        Período do Vínculo dos Colaboradores ({usuariosSelecionados.length})
                      </Label>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
                        Informe o início e a data de término (pode ser uma data futura ou em branco para vínculo indeterminado).
                      </p>
                    </div>

                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {usuariosSelecionados.map((uid) => {
                        const u = usuariosDisponiveis.find((usr) => usr.uid === uid);
                        const vConfig = usuariosVinculos[uid] || {
                          dataInicioVinculo: getHojeStr(),
                          dataFimVinculo: "",
                        };
                        const ehFuturo =
                          vConfig.dataFimVinculo &&
                          isDataFutura(vConfig.dataFimVinculo);

                        return (
                          <div
                            key={uid}
                            className="rounded-lg border border-zinc-200 bg-white p-3 space-y-2 dark:border-zinc-800 dark:bg-zinc-950 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                  {u?.nome || "Colaborador"}
                                </p>
                                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {u?.cargo || u?.email || "Sem cargo"}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleUsuario(uid)}
                                className="text-zinc-400 hover:text-red-500 p-1 rounded-md transition-colors"
                                title="Remover colaborador da escala"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              <div className="space-y-1">
                                <Label className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-zinc-400" />
                                  Início do Vínculo
                                </Label>
                                <Input
                                  type="date"
                                  value={vConfig.dataInicioVinculo || getHojeStr()}
                                  onChange={(e) =>
                                    handleUpdateUsuarioVinculo(
                                      uid,
                                      "dataInicioVinculo",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 text-[11px] bg-zinc-50 dark:bg-zinc-900"
                                />
                              </div>

                              <div className="space-y-1">
                                <Label className="text-[10px] font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-zinc-400" />
                                  Término (opcional / futuro)
                                </Label>
                                <Input
                                  type="date"
                                  value={vConfig.dataFimVinculo || ""}
                                  placeholder="Em aberto"
                                  onChange={(e) =>
                                    handleUpdateUsuarioVinculo(
                                      uid,
                                      "dataFimVinculo",
                                      e.target.value
                                    )
                                  }
                                  className="h-8 text-[11px] bg-zinc-50 dark:bg-zinc-900"
                                />
                              </div>
                            </div>

                            {vConfig.dataFimVinculo ? (
                              ehFuturo ? (
                                <p className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                                  &bull; Término programado para {formatarDataApenas(vConfig.dataFimVinculo)} (data futura).
                                </p>
                              ) : (
                                <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                  &bull; Vínculo encerra em {formatarDataApenas(vConfig.dataFimVinculo)}.
                                </p>
                              )
                            ) : (
                              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                                &bull; Vínculo por tempo indeterminado (em aberto).
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Configurar Troca de Folga (exclusivo 12x36) */}
                {tipo === "12x36" && usuariosSelecionados.length > 0 && (
                  <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="space-y-0.5">
                      <Label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <ArrowLeftRight className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        Configurar Troca de Folga (trocaCom)
                      </Label>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
                        Exclusivo para escalas 12x36: selecione os colaboradores da mesma diretoria (de outras escalas) com quem cada membro poderá trocar folgas.
                      </p>
                    </div>

                    {!diretoriaId ? (
                      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                        Selecione uma diretoria acima para listar os colegas elegíveis para troca de folga.
                      </div>
                    ) : colegasElegiveisTroca.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-zinc-200 bg-white p-3 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                        Nenhum colaborador da mesma diretoria encontrado fora desta escala para compor o mapa <code className="font-mono">trocaCom</code>.
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                          <Input
                            type="search"
                            placeholder="Filtrar colegas elegíveis por nome ou cargo..."
                            value={buscaTrocaColega}
                            onChange={(e) => setBuscaTrocaColega(e.target.value)}
                            className="pl-8 h-8 text-xs bg-white dark:bg-zinc-950"
                          />
                        </div>

                        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                          {usuariosSelecionados.map((uid) => {
                            const u = usuariosDisponiveis.find(
                              (usr) => usr.uid === uid
                            );
                            const selecionadosColegas = Array.isArray(
                              trocaComPorUsuario[uid]
                            )
                              ? trocaComPorUsuario[uid]
                              : [];
                            const visiveisUids = colegasElegiveisTrocaFiltrados.map(
                              (c) => c.uid
                            );
                            const todosVisiveisMarcados =
                              visiveisUids.length > 0 &&
                              visiveisUids.every((cid) =>
                                selecionadosColegas.includes(cid)
                              );

                            return (
                              <div
                                key={uid}
                                className="rounded-lg border border-zinc-200 bg-white p-3 space-y-2.5 dark:border-zinc-800 dark:bg-zinc-950 shadow-2xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2 dark:border-zinc-800/80">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                                      {u?.nome || "Colaborador"}
                                    </p>
                                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                      Pode trocar folga com{" "}
                                      <strong>{selecionadosColegas.length}</strong>{" "}
                                      colega(s)
                                    </p>
                                  </div>

                                  {visiveisUids.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleTodosTrocaCom(
                                          uid,
                                          visiveisUids,
                                          !todosVisiveisMarcados
                                        )
                                      }
                                      className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 underline-offset-2 hover:underline cursor-pointer"
                                    >
                                      {todosVisiveisMarcados
                                        ? "Desmarcar visíveis"
                                        : "Selecionar visíveis"}
                                    </button>
                                  )}
                                </div>

                                {colegasElegiveisTrocaFiltrados.length === 0 ? (
                                  <p className="text-[11px] italic text-zinc-400 py-1">
                                    Nenhum colega correspondente ao filtro.
                                  </p>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                                    {colegasElegiveisTrocaFiltrados.map(
                                      (colega) => {
                                        const marcado =
                                          selecionadosColegas.includes(
                                            colega.uid
                                          );
                                        const outrasEscalas =
                                          escalasPorUsuarioMap.get(colega.uid) ||
                                          [];

                                        return (
                                          <label
                                            key={colega.uid}
                                            className={cn(
                                              "flex items-start gap-2 rounded-md border p-2 text-xs transition-colors cursor-pointer select-none",
                                              marcado
                                                ? "border-amber-500/40 bg-amber-500/10 dark:border-amber-500/35 dark:bg-amber-500/15"
                                                : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:bg-zinc-900"
                                            )}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={marcado}
                                              onChange={() =>
                                                handleToggleTrocaCom(
                                                  uid,
                                                  colega.uid
                                                )
                                              }
                                              className="mt-0.5 h-3.5 w-3.5 rounded accent-amber-600 cursor-pointer shrink-0"
                                            />
                                            <div className="min-w-0 flex-1">
                                              <p className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                                {colega.nome}
                                              </p>
                                              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                                                {outrasEscalas.length > 0
                                                  ? outrasEscalas
                                                      .map(
                                                        (e) =>
                                                          `${e.nome} (${e.tipo})`
                                                      )
                                                      .join(", ")
                                                  : colega.cargo ||
                                                    "Mesma diretoria"}
                                              </p>
                                            </div>
                                          </label>
                                        );
                                      }
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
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
              form="escala-sheet-form"
              disabled={submitting || !podeGerenciarEscalas}
              title={
                !podeGerenciarEscalas
                  ? "Sem permissão para salvar escalas (gerenciar_escalas = true)"
                  : undefined
              }
              className={cn(
                !podeGerenciarEscalas &&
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
                  <Check className="h-4 w-4" />
                  Cadastrar Escala
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Sheet de Detalhes da Escala */}
      <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
        <SheetContent onClose={() => setDetailOpen(false)}>
          {escalaDetalhe && (
            <div className="space-y-6">
              <SheetHeader>
                <div className="inline-flex items-center gap-2">
                  <span
                    className={cn(
                      "font-mono rounded-md border px-2 py-0.5 text-xs font-bold",
                      escalaDetalhe.tipo === "12x36"
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                        : "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400"
                    )}
                  >
                    Escala {escalaDetalhe.tipo}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    &bull; {escalaDetalhe.diretoria}
                  </span>
                </div>
                <SheetTitle className="text-xl pt-1">
                  {escalaDetalhe.nome}
                </SheetTitle>
                <SheetDescription>
                  Parâmetros de jornada, horários de trabalho e histórico de alocações.
                </SheetDescription>
              </SheetHeader>

              {/* Informações Gerais */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-1">
                  <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                    Horário da Jornada
                  </span>
                  <p className="font-mono font-bold text-sm text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-zinc-500" />
                    {escalaDetalhe.entrada} &rarr; {escalaDetalhe.saida}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-1">
                  <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                    Regime de Trabalho
                  </span>
                  <p className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {escalaDetalhe.tipo === "12x36"
                      ? "Plantão 12x36"
                      : "Jornada 5x2"}
                  </p>
                  {escalaDetalhe.tipo === "12x36" && escalaDetalhe.dataInicio && (
                    <span className="text-[10px] text-zinc-400 block">
                      Início: {formatarDataApenas(escalaDetalhe.dataInicio)}
                    </span>
                  )}
                </div>
              </div>

              {/* Dias de Home Office */}
              <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 text-xs">
                <Label className="text-xs font-semibold text-zinc-500 flex items-center gap-1.5">
                  <Laptop className="h-3.5 w-3.5 text-purple-500" />
                  Dias Autorizados para Home Office
                </Label>
                {escalaDetalhe.tipo === "12x36" ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1">
                    Esta escala opera no modelo 12x36 presencial e não contempla regime de Home Office.
                  </p>
                ) : escalaDetalhe.diasHomeOffice?.length === 0 ? (
                  <p className="text-[11px] italic text-zinc-400 pt-1">
                    Sem dias de Home Office configurados nesta escala.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {escalaDetalhe.diasHomeOffice?.map((dia) => {
                      const dInfo =
                        DIAS_SEMANA.find((d) => d.id === dia) || {
                          full: dia,
                          label: dia,
                        };
                      return (
                        <span
                          key={dia}
                          className="inline-flex items-center gap-1 rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-xs font-medium text-purple-700 dark:text-purple-400"
                        >
                          {dInfo.full}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Usuários Atualmente Ativos na Escala */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    Colaboradores Ativos nesta Escala ({escalaDetalhe.usuarios?.length || 0})
                  </Label>
                </div>

                {escalaDetalhe.usuariosDetalhes?.length === 0 ? (
                  <p className="text-xs italic text-zinc-400 py-2">
                    Nenhum colaborador alocado no momento.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {escalaDetalhe.usuariosDetalhes?.map((u) => {
                      const ehFuturo =
                        u.dataFimVinculo && isDataFutura(u.dataFimVinculo);

                      return (
                        <div
                          key={u.uid}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                        >
                          <div>
                            <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                              {u.nome}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {u.cargo || u.email || "Sem cargo"}
                            </p>
                          </div>

                          <div className="flex flex-col items-start sm:items-end gap-1">
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              Ativo
                            </span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              Início:{" "}
                              <strong>{formatarDataApenas(u.dataInicioVinculo)}</strong>
                              {u.dataFimVinculo ? (
                                <>
                                  {" "}
                                  &bull; Término:{" "}
                                  <strong>{formatarDataApenas(u.dataFimVinculo)}</strong>
                                  {ehFuturo && (
                                    <span className="text-blue-600 dark:text-blue-400 ml-1 font-medium">
                                      (Futuro)
                                    </span>
                                  )}
                                </>
                              ) : (
                                <> &bull; Vínculo indeterminado</>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Histórico Completo de Vínculos */}
              <div className="space-y-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <Label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <History className="h-4 w-4 text-zinc-500" />
                  Histórico de Vínculos Registrados ({escalaDetalhe.vinculos?.length || 0})
                </Label>

                {escalaDetalhe.vinculos?.length === 0 ? (
                  <p className="text-xs italic text-zinc-400 py-1">
                    Nenhum histórico de vínculo gerado ainda.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {escalaDetalhe.vinculos?.map((v, idx) => {
                      const ehFuturo =
                        v.dataFimVinculo && isDataFutura(v.dataFimVinculo);

                      return (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs dark:border-zinc-800/80 dark:bg-zinc-900/40"
                        >
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {v.usuarioNome}
                          </span>

                          <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>
                              De: <strong>{formatarDataApenas(v.dataInicioVinculo)}</strong>
                            </span>
                            <span>&bull;</span>
                            <span>
                              Até:{" "}
                              {v.dataFimVinculo ? (
                                <>
                                  <strong>{formatarDataApenas(v.dataFimVinculo)}</strong>
                                  {ehFuturo && (
                                    <span className="ml-1 text-blue-600 dark:text-blue-400 font-medium">
                                      (Previsão futura)
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Em andamento (Indeterminado)
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <SheetFooter className="pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailOpen(false)}
                >
                  Fechar
                </Button>
                {podeGerenciarEscalas && (
                  <Button
                    type="button"
                    onClick={() => {
                      setDetailOpen(false);
                      handleOpenEditSheet(escalaDetalhe);
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-1.5" />
                    Editar Escala
                  </Button>
                )}
              </SheetFooter>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

