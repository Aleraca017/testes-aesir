"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ShieldCheck,
  Shield,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Trash2,
  ArrowLeft,
  Users,
  Building,
  Crown,
  UserCheck,
  Check,
  KeyRound,
  Tag,
  DoorClosedCog,
  BrainCircuit,
  Radio,
  Lock,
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
import {
  HeaderFilterPopover,
  CheckboxHeaderFilterContent,
  TableFilterChip,
} from "@/components/ui/table-header-filter";
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import {
  filterMenuForClientGroup,
  sanitizeClientGroupPermissoes,
} from "@/lib/client-access-routes";
import {
  buildClienteFilterOptions,
  getUsuarioClienteGroupKey,
  groupUsuariosByCliente,
} from "@/lib/usuarios-cliente-grouping";
import {
  DIRETORIA_ESCOPO,
  DIRETORIAS_PERMISSOES_OPCOES,
  resolvePermissaoDiretoria,
  getRouteDiretoriaEscopo,
  resolveDiretoriaAccess,
  canAccessDiretoriaEscopo,
} from "@/lib/diretorias-permissoes";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  collectSubtreeIds,
  collectAllMenuIds,
  FULL_MENU_NODE_BY_ID,
  ROUTE_ANCESTORS_BY_ID,
  extractMenuNodesForEscopo,
  getDiretoriaVisualConfig,
  summarizeGroupRoutesByModule,
} from "./grupos-acesso-route-utils";
import { GrupoAcessoSheet } from "./grupo-acesso-sheet";

const TIPOS_INTERNOS = [
  {
    valor: "operador",
    rotulo: "Operador",
    descricao: "Acesso operacional padrão aos módulos autorizados",
    icone: UserCheck,
  },
  {
    valor: "master",
    rotulo: "Master",
    descricao: "Acesso de coordenação ou gestão com privilégios ampliados",
    icone: Crown,
  },
];

export function GruposAcessoManagementView({ scope = "interno" }) {
  const isClienteScope = scope === "cliente";
  const normalizedScope = isClienteScope ? "cliente" : "interno";

  const gruposApiUrl = isClienteScope
    ? "/api/gerencia/portal-do-cliente/grupos-acesso"
    : "/api/gerencia/usuarios/grupos-acesso";
  const permissoesUsuarioApiUrl = isClienteScope
    ? "/api/gerencia/portal-do-cliente/grupos-acesso/permissoes-usuario"
    : "/api/gerencia/usuarios/grupos-acesso/permissoes-usuario";
  const catalogoApiUrl = isClienteScope
    ? null
    : "/api/gerencia/usuarios/grupos-acesso/catalogo-permissoes";

  const { apiFetch } = useApiAuth();
  const [grupos, setGrupos] = useState([]);
  const [auxiliares, setAuxiliares] = useState({
    diretorias: [],
    usuarios: [],
    catalogoPermissoes: [],
  });
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Navegação de Abas: "grupos" | "usuarios" | ("catalogo" apenas interno)
  const [activeTab, setActiveTab] = useState("grupos");

  // Filtros da aba de Usuários
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [selectedUserClientes, setSelectedUserClientes] = useState([]);

  // Estado da Sheet de Permissões do Usuário
  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [selectedUserForPerms, setSelectedUserForPerms] = useState(null);
  const [userPermissoesMap, setUserPermissoesMap] = useState({}); // { [id: string]: boolean }
  const [savingUserPerms, setSavingUserPerms] = useState(false);
  const [userPermSearch, setUserPermSearch] = useState("");
  const [userPermDiretoriaFilter, setUserPermDiretoriaFilter] = useState("todas");

  // Filtros e estados do Catálogo de Permissões (somente escopo interno)
  const [catalogoSearch, setCatalogoSearch] = useState("");
  const [catalogoFilterCategoria, setCatalogoFilterCategoria] = useState("todas");
  const [catalogoFilterDiretoria, setCatalogoFilterDiretoria] = useState("todas");
  const [deletingPermId, setDeletingPermId] = useState(null);

  // Sheet de Cadastro/Edição de Permissão no Catálogo
  const [permSheetOpen, setPermSheetOpen] = useState(false);
  const [permSheetMode, setPermSheetMode] = useState("create"); // "create" | "edit"
  const [permId, setPermId] = useState("");
  const [permDescricao, setPermDescricao] = useState("");
  const [permCategoria, setPermCategoria] = useState("Geral");
  const [permDiretoria, setPermDiretoria] = useState(DIRETORIA_ESCOPO.AMBAS);
  const [submittingPerm, setSubmittingPerm] = useState(false);

  // Estado da Sheet (Criação e Edição de Grupos)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedGrupo, setSelectedGrupo] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [diretoria, setDiretoria] = useState("");
  const [tipoInterno, setTipoInterno] = useState("operador"); // "operador" | "master"
  const [permissoes, setPermissoes] = useState([]);
  const [grupoPermDiretoriaFilter, setGrupoPermDiretoriaFilter] = useState("todas");
  const [membros, setMembros] = useState([]); // array de UIDs selecionados
  const [sheetTab, setSheetTab] = useState("dados");
  const [sheetSessionKey, setSheetSessionKey] = useState(0);
  const [initialSheetSnapshot, setInitialSheetSnapshot] = useState({
    permissoes: [],
    membros: [],
  });
  const [submitting, setSubmitting] = useState(false);

  const dirAccess = useMemo(
    () => resolveDiretoriaAccess(minhasPermissoes),
    [minhasPermissoes]
  );

  const diretoriasPermitidasOpcoes = useMemo(
    () =>
      DIRETORIAS_PERMISSOES_OPCOES.filter((opt) =>
        canAccessDiretoriaEscopo(opt.valor, dirAccess)
      ),
    [dirAccess]
  );

  // Carrega os dados da API
  const carregarDados = useCallback(async () => {
    try {
      const response = await apiFetch(gruposApiUrl, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar grupos", {
          description: data.error || "Não foi possível carregar os dados.",
        });
        setLoadingList(false);
        return;
      }

      setGrupos(data.grupos || []);
      setAuxiliares(
        data.auxiliares || {
          diretorias: [],
          usuarios: [],
          catalogoPermissoes: [],
        }
      );
      setMinhasPermissoes(data.minhasPermissoes || {});
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível consultar os grupos de acesso.",
      });
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch, gruposApiUrl]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarDados();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch(gruposApiUrl, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();

        if (isMounted) {
          if (!response.ok) {
            toast.error("Erro ao carregar grupos", {
              description: data.error || "Não foi possível carregar os dados.",
            });
            setLoadingList(false);
            return;
          }

          setGrupos(data.grupos || []);
          setAuxiliares(
            data.auxiliares || {
              diretorias: [],
              usuarios: [],
              catalogoPermissoes: [],
            }
          );
          setMinhasPermissoes(data.minhasPermissoes || {});
          setLoadingList(false);
        }
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível consultar os grupos de acesso.",
          });
          setLoadingList(false);
        }
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [apiFetch, gruposApiUrl]);

  // Menu de rotas visível conforme o escopo (clientes só enxergam rotas liberadas ao Portal do Cliente)
  const menuVisivelParaTipo = useMemo(
    () =>
      isClienteScope ? filterMenuForClientGroup(SIDEBAR_MENU) : SIDEBAR_MENU,
    [isClienteScope]
  );

  // Separação das rotas do menu por diretoria (exibindo apenas diretorias às quais o usuário tem permissão)
  const menuSectionsPorDiretoria = useMemo(() => {
    return DIRETORIAS_PERMISSOES_OPCOES.filter((opt) =>
      canAccessDiretoriaEscopo(opt.valor, dirAccess)
    )
      .map((opt) => {
        const items = extractMenuNodesForEscopo(
          menuVisivelParaTipo,
          opt.valor
        );
        const ids = collectAllMenuIds(items);
        return {
          escopo: opt.valor,
          meta: opt,
          items,
          ids,
        };
      })
      .filter((sec) => sec.items.length > 0);
  }, [menuVisivelParaTipo, dirAccess]);

  // Opções de diretorias formatadas para o SearchableSelect
  const opcoesDiretorias = useMemo(() => {
    return auxiliares.diretorias.map((d) => ({
      value: d.id,
      label: d.nome,
    }));
  }, [auxiliares.diretorias]);

  // Usuários disponíveis para inserção, filtrados pelo escopo (interno ou cliente)
  const usuariosDisponiveis = useMemo(() => {
    return auxiliares.usuarios.filter(
      (u) => u.tipoUsuario === normalizedScope
    );
  }, [auxiliares.usuarios, normalizedScope]);

  // Lista base de usuários do escopo atual (antes dos filtros de busca e cliente)
  const usuariosDoEscopo = usuariosDisponiveis;

  const userClienteFilterOptions = useMemo(
    () => (isClienteScope ? buildClienteFilterOptions(usuariosDoEscopo) : []),
    [isClienteScope, usuariosDoEscopo]
  );

  const membrosClienteSelectOptions = useMemo(() => {
    if (!isClienteScope) return [];
    return userClienteFilterOptions.map((opt) => ({
      value: opt.value,
      label: opt.label,
      color: opt.color || undefined,
      description: `${opt.count} ${opt.count === 1 ? "usuário" : "usuários"}`,
    }));
  }, [isClienteScope, userClienteFilterOptions]);

  // Outros grupos disponíveis para cópia rápida de rotas
  const outrosGrupos = useMemo(() => {
    if (sheetMode === "edit" && selectedGrupo?.id) {
      return grupos.filter((g) => g.id !== selectedGrupo.id);
    }
    return grupos;
  }, [grupos, sheetMode, selectedGrupo]);

  const userClienteOptionMap = useMemo(() => {
    const map = new Map();
    for (const opt of userClienteFilterOptions) {
      map.set(opt.value, opt);
    }
    return map;
  }, [userClienteFilterOptions]);

  const handleToggleUserClienteFilter = useCallback((val) => {
    setSelectedUserClientes((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  }, []);

  const handleClearUserFilters = useCallback(() => {
    setSelectedUserClientes([]);
    setUserSearchQuery("");
  }, []);

  // Lista de usuários para a aba de Permissões do Usuário
  const usuariosFiltradosAba = useMemo(() => {
    const termo = userSearchQuery.toLowerCase().trim();
    const selectedSet =
      isClienteScope && selectedUserClientes.length > 0
        ? new Set(selectedUserClientes)
        : null;

    return usuariosDoEscopo.filter((u) => {
      if (selectedSet && !selectedSet.has(getUsuarioClienteGroupKey(u))) {
        return false;
      }

      if (!termo) return true;
      return (
        u.nome?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo) ||
        u.clienteNome?.toLowerCase().includes(termo) ||
        u.grupoAcessoNome?.toLowerCase().includes(termo)
      );
    });
  }, [
    usuariosDoEscopo,
    userSearchQuery,
    isClienteScope,
    selectedUserClientes,
  ]);

  const usuariosAgrupadosPorClienteAba = useMemo(
    () =>
      isClienteScope ? groupUsuariosByCliente(usuariosFiltradosAba) : [],
    [isClienteScope, usuariosFiltradosAba]
  );

  const hasActiveUserFilters =
    Boolean(userSearchQuery.trim()) ||
    (isClienteScope && selectedUserClientes.length > 0);

  // Mapa rápido de diretoria por ID de permissão do catálogo
  const permDiretoriaMap = useMemo(() => {
    const map = new Map();
    (auxiliares.catalogoPermissoes || []).forEach((p) => {
      map.set(p.id, resolvePermissaoDiretoria(p.id, p));
    });
    return map;
  }, [auxiliares.catalogoPermissoes]);

  // Catálogo visível conforme permissões de diretoria do usuário logado
  const catalogoVisivel = useMemo(() => {
    return (auxiliares.catalogoPermissoes || [])
      .map((p) => ({
        ...p,
        diretoria: resolvePermissaoDiretoria(p.id, p),
      }))
      .filter((p) => canAccessDiretoriaEscopo(p.diretoria, dirAccess));
  }, [auxiliares.catalogoPermissoes, dirAccess]);

  // Total de permissões ativas visíveis no modal do usuário selecionado
  const userActivePermsCount = useMemo(() => {
    return catalogoVisivel.filter((p) => Boolean(userPermissoesMap[p.id]))
      .length;
  }, [catalogoVisivel, userPermissoesMap]);

  // Permissões cadastradas no catálogo filtradas por diretoria, categoria e busca
  const catalogoPermissoesFiltradas = useMemo(() => {
    const termo = catalogoSearch.toLowerCase().trim();
    return catalogoVisivel.filter((p) => {
      if (
        catalogoFilterDiretoria !== "todas" &&
        p.diretoria !== catalogoFilterDiretoria
      ) {
        return false;
      }
      if (
        catalogoFilterCategoria !== "todas" &&
        p.categoria !== catalogoFilterCategoria
      ) {
        return false;
      }
      if (!termo) return true;
      return (
        p.id?.toLowerCase().includes(termo) ||
        p.descricao?.toLowerCase().includes(termo) ||
        p.categoria?.toLowerCase().includes(termo)
      );
    });
  }, [
    catalogoVisivel,
    catalogoSearch,
    catalogoFilterCategoria,
    catalogoFilterDiretoria,
  ]);

  // Lista de categorias distintas presentes no catálogo visível
  const categoriasCatalogo = useMemo(() => {
    const cats = new Set(["Geral"]);
    catalogoVisivel.forEach((p) => {
      if (p.categoria) cats.add(p.categoria);
    });
    return Array.from(cats);
  }, [catalogoVisivel]);

  // Permissões exibidas dentro da Sheet do Usuário (com busca local e filtro de diretoria)
  const permissoesUsuarioSheet = useMemo(() => {
    const termo = userPermSearch.toLowerCase().trim();
    return catalogoVisivel.filter((p) => {
      if (
        userPermDiretoriaFilter !== "todas" &&
        p.diretoria !== userPermDiretoriaFilter
      ) {
        return false;
      }
      if (!termo) return true;
      return (
        p.id?.toLowerCase().includes(termo) ||
        p.descricao?.toLowerCase().includes(termo) ||
        p.categoria?.toLowerCase().includes(termo)
      );
    });
  }, [catalogoVisivel, userPermSearch, userPermDiretoriaFilter]);

  // Abertura da Sheet de Permissões do Usuário
  const handleOpenUserPermissions = (user) => {
    setSelectedUserForPerms(user);
    setUserPermSearch("");
    setUserPermDiretoriaFilter("todas");
    const existing = user.permissoes || {};
    const map = {};
    if (Array.isArray(existing)) {
      existing.forEach((id) => {
        if (id) map[id] = true;
      });
    } else if (typeof existing === "object" && existing !== null) {
      Object.entries(existing).forEach(([k, v]) => {
        map[k] = Boolean(v);
      });
    }
    setUserPermissoesMap(map);
    setUserSheetOpen(true);
  };

  // Alterna uma permissão individual do usuário (true <-> false)
  const handleToggleUserPerm = (permId) => {
    setUserPermissoesMap((prev) => ({
      ...prev,
      [permId]: !Boolean(prev[permId]),
    }));
  };

  // Alterna todas as permissões visíveis filtradas para o usuário
  const handleToggleAllUserPerms = () => {
    const alvo = permissoesUsuarioSheet;
    const isAllActive =
      alvo.length > 0 && alvo.every((p) => Boolean(userPermissoesMap[p.id]));

    setUserPermissoesMap((prev) => {
      const next = { ...prev };
      alvo.forEach((p) => {
        next[p.id] = !isAllActive;
      });
      return next;
    });
  };

  // Alterna todas as permissões de uma categoria ou diretoria específica para o usuário
  const handleToggleCategoryUserPerms = (itensCategoria) => {
    const allCategoryActive = itensCategoria.every((p) =>
      Boolean(userPermissoesMap[p.id])
    );
    setUserPermissoesMap((prev) => {
      const next = { ...prev };
      itensCategoria.forEach((p) => {
        next[p.id] = !allCategoryActive;
      });
      return next;
    });
  };

  // Abertura do formulário de criação de permissão no catálogo
  const handleOpenCreatePerm = (
    categoriaInicial = "Geral",
    diretoriaInicial = null
  ) => {
    if (!dirAccess.hasAny) {
      toast.error("Acesso restrito por diretoria", {
        description:
          "Você precisa da permissão 'permissoes_dips' ou 'permissoes_dop' para cadastrar permissões.",
      });
      return;
    }

    const defaultDir =
      diretoriaInicial &&
      canAccessDiretoriaEscopo(diretoriaInicial, dirAccess)
        ? diretoriaInicial
        : catalogoFilterDiretoria !== "todas" &&
          canAccessDiretoriaEscopo(catalogoFilterDiretoria, dirAccess)
        ? catalogoFilterDiretoria
        : diretoriasPermitidasOpcoes[0]?.valor || DIRETORIA_ESCOPO.AMBAS;

    setPermSheetMode("create");
    setPermId("");
    setPermDescricao("");
    setPermCategoria(categoriaInicial || "Geral");
    setPermDiretoria(defaultDir);
    setPermSheetOpen(true);
  };

  // Abertura do formulário de edição de permissão no catálogo
  const handleOpenEditPerm = (perm) => {
    setPermSheetMode("edit");
    setPermId(perm.id);
    setPermDescricao(perm.descricao || "");
    setPermCategoria(perm.categoria || "Geral");
    setPermDiretoria(resolvePermissaoDiretoria(perm.id, perm));
    setPermSheetOpen(true);
  };

  // Submissão de permissão no catálogo
  const handleSubmitPerm = async (e) => {
    e.preventDefault();
    if (!catalogoApiUrl) return;
    setSubmittingPerm(true);
    try {
      const isCreate = permSheetMode === "create";
      const method = isCreate ? "POST" : "PATCH";

      const response = await apiFetch(catalogoApiUrl, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: permId,
          descricao: permDescricao,
          categoria: permCategoria,
          diretoria: permDiretoria,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao salvar permissão", {
          description: data.error || "Não foi possível salvar a permissão.",
        });
        setSubmittingPerm(false);
        return;
      }

      toast.success(
        isCreate ? "Permissão cadastrada com sucesso" : "Permissão atualizada",
        {
          description: `A permissão "${data.permissao?.id || permId}" está disponível para atribuição.`,
        }
      );

      if (isCreate) {
        setAuxiliares((prev) => ({
          ...prev,
          catalogoPermissoes: [
            ...(prev.catalogoPermissoes || []),
            data.permissao,
          ].sort(
            (a, b) =>
              a.categoria.localeCompare(b.categoria, "pt-BR") ||
              a.id.localeCompare(b.id, "pt-BR")
          ),
        }));
      } else {
        setAuxiliares((prev) => ({
          ...prev,
          catalogoPermissoes: (prev.catalogoPermissoes || []).map((p) =>
            p.id === permId
              ? {
                  ...p,
                  descricao: permDescricao,
                  categoria: permCategoria,
                  diretoria: data.permissao?.diretoria || permDiretoria,
                }
              : p
          ),
        }));
      }

      setPermSheetOpen(false);
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao se comunicar com o servidor.",
      });
    } finally {
      setSubmittingPerm(false);
    }
  };

  // Exclusão de permissão do catálogo
  const handleDeletePerm = async (perm) => {
    if (!catalogoApiUrl) return;
    const confirmou = window.confirm(
      `Deseja realmente remover a permissão "${perm.id}" do catálogo do sistema?`
    );
    if (!confirmou) return;

    setDeletingPermId(perm.id);
    try {
      const response = await apiFetch(
        `${catalogoApiUrl}?id=${encodeURIComponent(perm.id)}`,
        { method: "DELETE" }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao excluir", {
          description: data.error || "Não foi possível remover a permissão.",
        });
        setDeletingPermId(null);
        return;
      }

      toast.success("Permissão removida", {
        description: `A permissão "${perm.id}" foi excluída do catálogo.`,
      });

      setAuxiliares((prev) => ({
        ...prev,
        catalogoPermissoes: (prev.catalogoPermissoes || []).filter(
          (p) => p.id !== perm.id
        ),
      }));
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setDeletingPermId(null);
    }
  };

  // Salva permissões do usuário no Firestore
  const handleSaveUserPermissions = async (e) => {
    e.preventDefault();
    if (!selectedUserForPerms?.uid) return;

    setSavingUserPerms(true);
    try {
      const response = await apiFetch(permissoesUsuarioApiUrl, {
        method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uid: selectedUserForPerms.uid,
            permissoes: userPermissoesMap,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao salvar permissões", {
          description: data.error || "Não foi possível atualizar as permissões do usuário.",
        });
        setSavingUserPerms(false);
        return;
      }

      toast.success("Permissões salvas com sucesso", {
        description: `As permissões de ${selectedUserForPerms.nome || selectedUserForPerms.email} foram atualizadas no Firestore.`,
      });

      // Atualiza o usuário no state de auxiliares
      setAuxiliares((prev) => ({
        ...prev,
        usuarios: prev.usuarios.map((u) =>
          u.uid === selectedUserForPerms.uid
            ? { ...u, permissoes: data.permissoes }
            : u
        ),
      }));

      setUserSheetOpen(false);
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao enviar dados para o servidor.",
      });
    } finally {
      setSavingUserPerms(false);
    }
  };

  // Abertura para criação de grupo
  const handleOpenCreateSheet = () => {
    setSheetMode("create");
    setSelectedGrupo(null);
    setNome("");
    setDescricao("");
    setDiretoria(auxiliares.diretorias[0]?.id || "");
    setTipoInterno("operador");
    setPermissoes([]);
    setGrupoPermDiretoriaFilter("todas");
    setMembros([]);
    setInitialSheetSnapshot({ permissoes: [], membros: [] });
    setSheetTab("dados");
    setSheetSessionKey((k) => k + 1);
    setSheetOpen(true);
  };

  // Abertura para edição de grupo (permite abrir direto na aba de rotas ou membros)
  const handleOpenEditSheet = (grupo, initialTab = "dados") => {
    setSheetMode("edit");
    setSelectedGrupo(grupo);
    setNome(grupo.nome || "");
    setDescricao(grupo.descricao || "");
    setDiretoria(grupo.diretoria || "");
    setTipoInterno(grupo.tipoInterno || "operador");
    const initialPerms = Array.isArray(grupo.permissoes) ? grupo.permissoes : [];
    const sanitizedPerms = isClienteScope
      ? sanitizeClientGroupPermissoes(initialPerms)
      : initialPerms;
    const initialMembers = Array.isArray(grupo.membros) ? grupo.membros : [];
    setPermissoes(sanitizedPerms);
    setGrupoPermDiretoriaFilter("todas");
    setMembros(initialMembers);
    setInitialSheetSnapshot({
      permissoes: sanitizedPerms,
      membros: initialMembers,
    });
    setSheetTab(initialTab);
    setSheetSessionKey((k) => k + 1);
    setSheetOpen(true);
  };

  // Alterna qualquer rota ou subrota em cascata (seleciona/desmarca descendentes visíveis e preserva ancestrais com filhos de outras diretorias)
  const handleToggleRota = (node, ancestors = []) => {
    const subtreeIds = collectSubtreeIds(node);
    const isAllSelected = subtreeIds.every((id) => permissoes.includes(id));

    setPermissoes((prev) => {
      if (isAllSelected) {
        const toRemove = new Set(subtreeIds);
        const nextSet = new Set(prev.filter((id) => !toRemove.has(id)));

        // Mantém contêineres que ainda possuam alguma subrota selecionada em outra diretoria
        for (const id of subtreeIds) {
          const fullNode = FULL_MENU_NODE_BY_ID.get(id);
          if (
            fullNode &&
            Array.isArray(fullNode.children) &&
            fullNode.children.length > 0 &&
            fullNode.children.some((child) => nextSet.has(child.id))
          ) {
            nextSet.add(id);
          }
        }

        // Remove ancestrais que ficaram sem nenhuma subrota selecionada no menu completo
        for (let i = ancestors.length - 1; i >= 0; i--) {
          const ancestor = ancestors[i];
          const fullAncestor = FULL_MENU_NODE_BY_ID.get(ancestor.id) || ancestor;
          const hasSelectedChild = (fullAncestor.children || []).some((child) =>
            nextSet.has(child.id)
          );
          if (!hasSelectedChild) {
            nextSet.delete(ancestor.id);
          }
        }

        return Array.from(nextSet);
      }

      const combined = new Set([
        ...prev,
        ...subtreeIds,
        ...ancestors.map((a) => a.id),
      ]);
      return Array.from(combined);
    });
  };

  // Marcar ou desmarcar um conjunto específico de permissões de rota (todas visíveis ou de uma diretoria)
  const toggleRouteIdsBatch = (idsList) => {
    if (!Array.isArray(idsList) || idsList.length === 0) return;
    const allSelected = idsList.every((id) => permissoes.includes(id));

    setPermissoes((prev) => {
      if (allSelected) {
        const toRemove = new Set(idsList);
        const nextSet = new Set(prev.filter((id) => !toRemove.has(id)));

        // Mantém ancestrais caso alguma subrota de outra diretoria siga selecionada
        for (const id of idsList) {
          const fullNode = FULL_MENU_NODE_BY_ID.get(id);
          if (
            fullNode &&
            Array.isArray(fullNode.children) &&
            fullNode.children.length > 0 &&
            fullNode.children.some((child) => nextSet.has(child.id))
          ) {
            nextSet.add(id);
          }
        }

        return Array.from(nextSet);
      }

      const combined = new Set([...prev, ...idsList]);
      // Garante que ancestrais reais de rotas selecionadas (ex.: 'gerencia' para 'gerencia-dop') sejam incluídos
      menuSectionsPorDiretoria.forEach((sec) => {
        sec.items.forEach((item) => {
          if (
            Array.isArray(item._ancestors) &&
            collectSubtreeIds(item).some((id) => combined.has(id))
          ) {
            item._ancestors.forEach((anc) => combined.add(anc.id));
          }
        });
      });
      return Array.from(combined);
    });
  };

  // Copia as rotas visíveis de outro grupo preservando rotas ocultas de diretorias restritas
  const handleApplyCopiedRoutes = (sourceGrupo) => {
    if (!sourceGrupo) return;
    const sourceRaw = Array.isArray(sourceGrupo.permissoes)
      ? sourceGrupo.permissoes
      : [];
    const sanitizedSource = isClienteScope
      ? sanitizeClientGroupPermissoes(sourceRaw)
      : sourceRaw;
    const allowedFromSource = sanitizedSource.filter((routeId) =>
      canAccessDiretoriaEscopo(getRouteDiretoriaEscopo(routeId), dirAccess)
    );

    setPermissoes((prev) => {
      const preservedHidden = new Set();
      for (const routeId of prev) {
        if (
          !canAccessDiretoriaEscopo(
            getRouteDiretoriaEscopo(routeId),
            dirAccess
          )
        ) {
          preservedHidden.add(routeId);
          const ancestors = ROUTE_ANCESTORS_BY_ID.get(routeId) || [];
          for (const ancId of ancestors) {
            preservedHidden.add(ancId);
          }
        }
      }

      const nextSet = new Set([...preservedHidden, ...allowedFromSource]);
      for (const routeId of allowedFromSource) {
        const ancestors = ROUTE_ANCESTORS_BY_ID.get(routeId) || [];
        for (const ancId of ancestors) {
          nextSet.add(ancId);
        }
      }
      return Array.from(nextSet);
    });

    toast.success("Rotas copiadas com sucesso", {
      description: `As rotas visíveis do grupo "${sourceGrupo.nome}" foram aplicadas.`,
    });
  };

  // Alterna inclusão de membro
  const handleToggleMembro = (uid) => {
    setMembros((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  // Marca ou desmarca um lote de usuários (filtrados ou de uma empresa)
  const handleToggleBatchMembers = (uids, shouldSelect) => {
    if (!Array.isArray(uids) || uids.length === 0) return;
    setMembros((prev) => {
      const nextSet = new Set(prev);
      for (const uid of uids) {
        if (shouldSelect) {
          nextSet.add(uid);
        } else {
          nextSet.delete(uid);
        }
      }
      return Array.from(nextSet);
    });
  };

  // Limpar todos os membros selecionados
  const handleClearAllMembers = () => {
    setMembros([]);
  };

  // Submissão do formulário (Criação ou Edição)
  const handleSubmitSheet = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    const payload = {
      nome,
      descricao,
      diretoria,
      tipoInterno: isClienteScope ? null : tipoInterno,
      permissoes,
      membros,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch(gruposApiUrl, {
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

        toast.success("Grupo de acesso criado com sucesso", {
          description: `O grupo ${data.grupo.nome} foi cadastrado com ${data.grupo.quantidadeMembros} membro(s).`,
        });

        // Encontra o nome da diretoria para exibição na tabela
        const dirObj = auxiliares.diretorias.find((d) => d.id === diretoria);
        const novoGrupo = {
          ...data.grupo,
          diretoriaNome: dirObj ? dirObj.nome : "Diretoria não informada",
        };
        const memberSet = new Set(Array.isArray(data.grupo.membros) ? data.grupo.membros : membros);

        setGrupos((prev) => [
          novoGrupo,
          ...prev.map((g) => {
            const prevMembers = Array.isArray(g.membros) ? g.membros : [];
            const nextMembers = prevMembers.filter((uid) => !memberSet.has(uid));
            if (nextMembers.length === prevMembers.length) return g;
            return {
              ...g,
              membros: nextMembers,
              quantidadeMembros: nextMembers.length,
            };
          }),
        ]);
        setAuxiliares((prev) => ({
          ...prev,
          usuarios: prev.usuarios.map((u) =>
            memberSet.has(u.uid)
              ? {
                  ...u,
                  grupoAcessoId: data.grupo.id,
                  grupoAcessoNome: data.grupo.nome,
                }
              : u
          ),
        }));
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedGrupo) {
        const response = await apiFetch(gruposApiUrl, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedGrupo.id,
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

        toast.success("Grupo atualizado com sucesso", {
          description: `Dados de ${nome} salvos com sucesso.`,
        });

        const dirObj = auxiliares.diretorias.find((d) => d.id === diretoria);
        const savedMembers = Array.isArray(data.grupo?.membros)
          ? data.grupo.membros
          : membros;
        const memberSet = new Set(savedMembers);
        const savedNome = data.grupo?.nome || nome;

        setGrupos((prev) =>
          prev.map((g) => {
            if (g.id === selectedGrupo.id) {
              return {
                ...g,
                ...payload,
                nome: savedNome,
                membros: savedMembers,
                permissoes: data.grupo?.permissoes ?? payload.permissoes,
                diretoriaNome: dirObj ? dirObj.nome : g.diretoriaNome,
                quantidadeMembros: savedMembers.length,
              };
            }
            const prevMembers = Array.isArray(g.membros) ? g.membros : [];
            const nextMembers = prevMembers.filter((uid) => !memberSet.has(uid));
            if (nextMembers.length === prevMembers.length) return g;
            return {
              ...g,
              membros: nextMembers,
              quantidadeMembros: nextMembers.length,
            };
          })
        );
        setAuxiliares((prev) => ({
          ...prev,
          usuarios: prev.usuarios.map((u) => {
            if (memberSet.has(u.uid)) {
              return {
                ...u,
                grupoAcessoId: selectedGrupo.id,
                grupoAcessoNome: savedNome,
              };
            }
            if (u.grupoAcessoId === selectedGrupo.id) {
              return {
                ...u,
                grupoAcessoId: null,
                grupoAcessoNome: null,
              };
            }
            return u;
          }),
        }));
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

  // Exclusão de grupo
  const handleDeleteGrupo = async (grupo) => {
    const confirmou = window.confirm(
      `Deseja realmente remover o grupo de acesso "${grupo.nome}"? Os usuários vinculados serão desvinculados.`
    );
    if (!confirmou) return;

    setDeletingId(grupo.id);
    try {
      const response = await apiFetch(
        `${gruposApiUrl}?id=${encodeURIComponent(grupo.id)}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao excluir", {
          description: data.error || "Não foi possível remover o grupo.",
        });
        setDeletingId(null);
        return;
      }

      toast.success("Grupo excluído", {
        description: `O grupo ${grupo.nome} foi removido com sucesso.`,
      });

      setGrupos((prev) => prev.filter((g) => g.id !== grupo.id));
      setAuxiliares((prev) => ({
        ...prev,
        usuarios: prev.usuarios.map((u) =>
          u.grupoAcessoId === grupo.id
            ? { ...u, grupoAcessoId: null, grupoAcessoNome: null }
            : u
        ),
      }));
    } catch {
      toast.error("Erro de conexão", {
        description: "Falha ao solicitar exclusão do grupo.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  // Filtro de grupos na tabela
  const gruposFiltrados = grupos.filter((g) => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return true;
    return (
      g.nome?.toLowerCase().includes(termo) ||
      g.descricao?.toLowerCase().includes(termo) ||
      g.diretoriaNome?.toLowerCase().includes(termo) ||
      g.tipo?.toLowerCase().includes(termo) ||
      g.tipoInterno?.toLowerCase().includes(termo)
    );
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho da Página */}
      <motion.div
        data-tour="grupos-acesso-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            {isClienteScope ? (
              <>
                <span>Gerência</span>
                <span>&bull;</span>
                <span>Portal do Cliente</span>
                <span>&bull;</span>
                <span>Grupos de Acesso</span>
              </>
            ) : (
              <>
                <Link
                  href="/gerencia/usuarios/internos"
                  className="hover:underline flex items-center gap-1 text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Usuários Internos
                </Link>
                <span>&bull;</span>
                <span>Acessos e Permissões</span>
              </>
            )}
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            {isClienteScope ? (
              <>
                <ShieldCheck className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
                Grupos de Acesso
              </>
            ) : (
              <>
                <DoorClosedCog className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
                Acessos e Permissões
              </>
            )}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {isClienteScope
              ? "Configure perfis de acesso ao Portal do Cliente, defina os módulos autorizados por diretoria e gerencie permissões individuais das contas de clientes."
              : "Parametrize perfis de permissão internos, regras por diretoria, permissões individuais de colaboradores e o catálogo de ações do sistema."}
          </p>

          {!loadingList && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Visibilidade ativa:
              </span>
              {dirAccess.dips && (
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <BrainCircuit className="h-3 w-3" />
                  Inteligência (DIPS)
                </span>
              )}
              {dirAccess.dop && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Radio className="h-3 w-3" />
                  Operação (DOP)
                </span>
              )}
              {!dirAccess.hasAny && (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                  <Lock className="h-3 w-3" />
                  Restrita (requer permissoes_dips ou permissoes_dop)
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isClienteScope && (
            <Link
              href="/gerencia/portal-do-cliente/usuarios"
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            >
              <Users className="h-4 w-4" />
              Usuários
            </Link>
          )}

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

          {activeTab === "grupos" && (
            <Button type="button" data-tour="grupos-acesso-novo-grupo" onClick={handleOpenCreateSheet}>
              <Plus className="h-4 w-4" />
              Cadastrar Grupo
            </Button>
          )}

          {!isClienteScope && activeTab === "catalogo" && dirAccess.hasAny && (
            <Button type="button" data-tour="grupos-acesso-nova-permissao" onClick={() => handleOpenCreatePerm()}>
              <Plus className="h-4 w-4" />
              Nova Permissão
            </Button>
          )}

          {!isClienteScope && activeTab === "usuarios" && dirAccess.hasAny && (
            <Button
              type="button"
              data-tour="grupos-acesso-nova-permissao"
              variant="outline"
              size="sm"
              onClick={() => handleOpenCreatePerm()}
              className="text-xs gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Nova Permissão
            </Button>
          )}
        </div>
      </motion.div>

      {/* Navegação de Abas */}
      <div data-tour="grupos-acesso-abas" className="flex border-b border-zinc-200 dark:border-zinc-800 gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("grupos")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "grupos"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <ShieldCheck className="h-4 w-4" />
          Grupos de Acesso
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {grupos.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("usuarios")}
          className={cn(
            "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
            activeTab === "usuarios"
              ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
              : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          )}
        >
          <KeyRound className="h-4 w-4" />
          Permissões do Usuário
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {auxiliares.usuarios.length}
          </span>
        </button>

        {!isClienteScope && (
          <button
            type="button"
            onClick={() => setActiveTab("catalogo")}
            className={cn(
              "flex items-center gap-2 pb-3 text-sm font-semibold transition-colors relative cursor-pointer",
              activeTab === "catalogo"
                ? "text-zinc-950 dark:text-zinc-50 border-b-2 border-zinc-950 dark:border-zinc-100 -mb-px"
                : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
            )}
          >
            <Tag className="h-4 w-4" />
            Catálogo de Permissões
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {catalogoVisivel.length}
            </span>
          </button>
        )}
      </div>

      {/* Tabela Principal de Grupos */}
      {activeTab === "grupos" && (
        <motion.div
          key="aba-grupos"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div data-tour="grupos-acesso-filtros" className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome ou diretoria..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{gruposFiltrados.length}</strong> grupo(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando grupos de acesso...</span>
              </div>
            ) : gruposFiltrados.length === 0 ? (
              <div data-tour="grupos-acesso-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ShieldCheck className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum grupo de acesso encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Cadastrar Grupo&rdquo; para criar o primeiro perfil de permissão.
                </p>
              </div>
            ) : (
              <div data-tour="grupos-acesso-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead className="w-1/3">Nome do Grupo</TableHead>
                      <TableHead>Diretoria</TableHead>
                      <TableHead>Permissões</TableHead>
                      <TableHead className="text-center w-36">Membros</TableHead>
                      <TableHead className="text-right w-36">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gruposFiltrados.map((g) => {
                      const isDeleting = deletingId === g.id;
                      return (
                        <TableRow key={g.id}>
                          {/* Nome e Badges */}
                          <TableCell className="align-top">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                                  {g.nome}
                                </span>

                                {/* Badge de Tipo */}
                                {isClienteScope ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">
                                    <Building className="h-2.5 w-2.5" />
                                    Portal do Cliente
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                    <Shield className="h-2.5 w-2.5" />
                                    Interno &bull; {g.tipoInterno === "master" ? "Master" : "Operador"}
                                  </span>
                                )}
                              </div>

                              {g.descricao && (
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
                                  {g.descricao}
                                </p>
                              )}
                            </div>
                          </TableCell>

                          {/* Diretoria */}
                          <TableCell className="text-xs text-zinc-700 dark:text-zinc-300 align-top">
                            {g.diretoriaNome || "Diretoria não informada"}
                          </TableCell>

                          {/* Permissões */}
                          <TableCell className="text-xs align-top">
                            {(() => {
                              if (!dirAccess.hasAny) {
                                return (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                    <Lock className="h-3 w-3" />
                                    Visibilidade restrita
                                  </span>
                                );
                              }
                              const summary = summarizeGroupRoutesByModule(
                                g.permissoes || [],
                                menuVisivelParaTipo,
                                dirAccess
                              );
                              const visibleModules = summary.modules.slice(0, 3);
                              const remainingModules = summary.modules.slice(3);
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditSheet(g, "rotas")}
                                  title="Gerenciar rotas deste grupo"
                                  className="group/perms flex flex-col items-start gap-1.5 text-left cursor-pointer rounded-md -m-1 p-1 transition-colors hover:bg-zinc-100/70 dark:hover:bg-zinc-900/70"
                                >
                                  <span className="font-medium text-zinc-900 dark:text-zinc-100 group-hover/perms:underline">
                                    {summary.totalVisibleLeaves} rota(s)
                                  </span>
                                  {summary.modules.length === 0 ? (
                                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                      Sem módulos autorizados visíveis
                                    </span>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1">
                                      {visibleModules.map((mod) => {
                                        const ModIcon = mod.icon;
                                        return (
                                          <Tooltip
                                            key={mod.id}
                                            content={mod.selectedLabels.join(", ")}
                                          >
                                            <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                              <ModIcon className="h-2.5 w-2.5 text-zinc-500 shrink-0" />
                                              <span>{mod.label}</span>
                                              <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                                                ({mod.selectedCount})
                                              </span>
                                            </span>
                                          </Tooltip>
                                        );
                                      })}
                                      {remainingModules.length > 0 && (
                                        <Tooltip
                                          content={remainingModules
                                            .map(
                                              (mod) =>
                                                `${mod.label} (${mod.selectedCount})`
                                            )
                                            .join(" • ")}
                                        >
                                          <span className="inline-flex items-center rounded-md border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                            +{remainingModules.length}
                                          </span>
                                        </Tooltip>
                                      )}
                                    </div>
                                  )}
                                </button>
                              );
                            })()}
                          </TableCell>

                          {/* Quantidade de Membros */}
                          <TableCell className="text-center align-top">
                            <button
                              type="button"
                              onClick={() => handleOpenEditSheet(g, "membros")}
                              title="Gerenciar usuários vinculados"
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-400 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800 cursor-pointer"
                            >
                              <Users className="h-3 w-3 text-zinc-500" />
                              {g.quantidadeMembros || 0}
                            </button>
                          </TableCell>

                          {/* Ações */}
                          <TableCell className="text-right align-top">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditSheet(g)}
                                title="Editar grupo"
                                className="h-8 px-2.5 text-xs"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </Button>

                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                disabled={isDeleting}
                                onClick={() => handleDeleteGrupo(g)}
                                title="Excluir grupo"
                                className="h-8 px-2.5 text-xs"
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
    )}

      {/* Aba de Permissões do Usuário */}
      {activeTab === "usuarios" && (
        <motion.div
          key="aba-usuarios"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader className="pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div data-tour="grupos-acesso-filtros" className="relative w-full sm:w-80 shrink-0">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      type="search"
                      placeholder={
                        isClienteScope
                          ? "Buscar por nome, e-mail, cargo, cliente ou grupo..."
                          : "Buscar por nome, e-mail, cargo ou grupo..."
                      }
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      className="pl-9 h-9 text-xs"
                    />
                  </div>

                  {isClienteScope && selectedUserClientes.length > 0 && (
                    <div className="hidden sm:flex items-center gap-1.5 min-w-0 overflow-hidden">
                      {selectedUserClientes.slice(0, 2).map((key) => {
                        const opt = userClienteOptionMap.get(key);
                        return (
                          <TableFilterChip
                            key={key}
                            accent="blue"
                            className="shrink-0"
                            onRemove={() => handleToggleUserClienteFilter(key)}
                          >
                            {opt?.color && (
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: opt.color }}
                              />
                            )}
                            <span className="max-w-[140px] truncate">
                              {opt?.label || "Cliente"}
                            </span>
                          </TableFilterChip>
                        );
                      })}
                      {selectedUserClientes.length > 2 && (
                        <span className="shrink-0 rounded-full border border-blue-500/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                          +{selectedUserClientes.length - 2}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedUserClientes([])}
                        className="shrink-0 whitespace-nowrap text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
                  <span className="whitespace-nowrap text-xs text-zinc-500 dark:text-zinc-400">
                    Total: <strong>{usuariosFiltradosAba.length}</strong> usuário(s)
                    {isClienteScope &&
                      usuariosAgrupadosPorClienteAba.length > 0 && (
                        <>
                          {" "}
                          &bull;{" "}
                          <strong>{usuariosAgrupadosPorClienteAba.length}</strong>{" "}
                          cliente(s)
                        </>
                      )}
                  </span>
                  {isClienteScope && selectedUserClientes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedUserClientes([])}
                      className="sm:hidden whitespace-nowrap text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400 cursor-pointer"
                    >
                      Limpar filtros ({selectedUserClientes.length})
                    </button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">Carregando permissões dos usuários...</span>
                </div>
              ) : usuariosDoEscopo.length === 0 ? (
                <div data-tour="grupos-acesso-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <KeyRound className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhum usuário encontrado
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Tente ajustar o termo de busca.
                  </p>
                </div>
              ) : (
                <div data-tour="grupos-acesso-tabela" className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                      <TableRow>
                        <TableHead className="w-1/3">
                          {isClienteScope ? "Usuário" : "Colaborador"}
                        </TableHead>
                        {isClienteScope && (
                          <TableHead>
                            <HeaderFilterPopover
                              accent="blue"
                              label="Cliente"
                              active={selectedUserClientes.length > 0}
                              activeCount={selectedUserClientes.length}
                              popoverWidth={288}
                            >
                              {({ close }) => (
                                <CheckboxHeaderFilterContent
                                  accent="blue"
                                  title="Filtrar por Cliente"
                                  options={userClienteFilterOptions}
                                  selectedValues={selectedUserClientes}
                                  onToggleValue={handleToggleUserClienteFilter}
                                  onClear={() => setSelectedUserClientes([])}
                                  searchable
                                  searchPlaceholder="Buscar cliente..."
                                  emptyText="Nenhum cliente encontrado."
                                  onClose={close}
                                />
                              )}
                            </HeaderFilterPopover>
                          </TableHead>
                        )}
                        <TableHead>Grupo Vinculado</TableHead>
                        <TableHead>Permissões Ativas</TableHead>
                        <TableHead className="text-right w-44">Ações</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {(() => {
                        const renderUserPermRow = (u) => {
                          const rawActiveKeys =
                            u.permissoes && typeof u.permissoes === "object"
                              ? Object.keys(u.permissoes).filter((k) =>
                                  Boolean(u.permissoes[k])
                                )
                              : Array.isArray(u.permissoes)
                              ? u.permissoes
                              : [];
                          const activeKeys = rawActiveKeys.filter((k) =>
                            canAccessDiretoriaEscopo(
                              permDiretoriaMap.get(k) ||
                                resolvePermissaoDiretoria(k),
                              dirAccess
                            )
                          );
                          const activeCount = activeKeys.length;

                          return (
                            <TableRow key={u.uid}>
                              {/* Colaborador */}
                              <TableCell className="align-top">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                    {(u.nome || u.email || "U")
                                      .slice(0, 2)
                                      .toUpperCase()}
                                  </div>
                                  <div className="truncate space-y-0.5">
                                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 leading-none truncate">
                                      {u.nome || u.email}
                                    </p>
                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                      {u.email}
                                    </p>
                                    {u.cargo && (
                                      <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                        {u.cargo}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </TableCell>

                              {/* Cliente (somente escopo cliente) */}
                              {isClienteScope && (
                                <TableCell className="align-top">
                                  {u.clienteNome ? (
                                    <span
                                      className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                    >
                                      <span
                                        className="h-2 w-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor:
                                            u.clienteCor || "#3b82f6",
                                        }}
                                      />
                                      <span>{u.clienteNome}</span>
                                    </span>
                                  ) : (
                                    <span className="text-xs text-zinc-400 dark:text-zinc-500 italic">
                                      Não vinculado
                                    </span>
                                  )}
                                </TableCell>
                              )}

                              {/* Grupo Vinculado */}
                              <TableCell className="align-top">
                                {u.grupoAcessoNome ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-100/80 px-2.5 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                    <ShieldCheck className="h-3 w-3 text-zinc-500" />
                                    {u.grupoAcessoNome}
                                  </span>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500 italic">
                                    Sem grupo vinculado
                                  </span>
                                )}
                              </TableCell>

                              {/* Permissões Ativas */}
                              <TableCell className="align-top text-xs">
                                {!dirAccess.hasAny ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                    <Lock className="h-3 w-3" />
                                    Visibilidade restrita
                                  </span>
                                ) : activeCount === 0 ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                    Nenhuma permissão
                                  </span>
                                ) : (
                                  <div className="space-y-0.5">
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                      <Check className="h-3 w-3" />
                                      {activeCount} permissão(ões) ativa(s)
                                    </span>
                                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                                      {activeKeys.slice(0, 3).join(", ")}
                                      {activeKeys.length > 3
                                        ? ` (+${activeKeys.length - 3})`
                                        : ""}
                                    </p>
                                  </div>
                                )}
                              </TableCell>

                              {/* Ações */}
                              <TableCell className="text-right align-top">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenUserPermissions(u)}
                                  className="h-8 px-2.5 text-xs gap-1.5"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  Gerenciar Permissões
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        };

                        if (usuariosFiltradosAba.length === 0) {
                          return (
                            <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
                              <TableCell
                                colSpan={isClienteScope ? 5 : 4}
                                className="py-12 text-center"
                              >
                                <div
                                  data-tour="grupos-acesso-vazio"
                                  className="flex flex-col items-center justify-center gap-2"
                                >
                                  <KeyRound className="h-8 w-8 text-zinc-400" />
                                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                                    Nenhum usuário encontrado para os filtros aplicados
                                  </p>
                                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    Tente ajustar o termo de busca ou limpar os filtros selecionados.
                                  </p>
                                  {hasActiveUserFilters && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={handleClearUserFilters}
                                      className="mt-1"
                                    >
                                      Limpar filtros
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        }

                        if (isClienteScope) {
                          return usuariosAgrupadosPorClienteAba.map((group) => (
                            <React.Fragment key={group.key}>
                              <TableRow className="bg-zinc-100/90 hover:bg-zinc-100/90 dark:bg-zinc-900/80 dark:hover:bg-zinc-900/80 border-y border-zinc-200 dark:border-zinc-800">
                                <TableCell
                                  colSpan={5}
                                  className="py-2 px-4"
                                  style={
                                    group.color
                                      ? {
                                          borderLeft: `3px solid ${group.color}`,
                                        }
                                      : undefined
                                  }
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {group.color ? (
                                        <span
                                          className="h-2.5 w-2.5 rounded-full shrink-0"
                                          style={{
                                            backgroundColor: group.color,
                                          }}
                                        />
                                      ) : (
                                        <Building className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                                      )}
                                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 truncate">
                                        {group.label}
                                      </span>
                                    </div>
                                    <span className="shrink-0 rounded-full border border-zinc-200 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-300">
                                      {group.usuarios.length}{" "}
                                      {group.usuarios.length === 1
                                        ? "usuário"
                                        : "usuários"}
                                    </span>
                                  </div>
                                </TableCell>
                              </TableRow>
                              {group.usuarios.map(renderUserPermRow)}
                            </React.Fragment>
                          ));
                        }

                        return usuariosFiltradosAba.map(renderUserPermRow);
                      })()}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Aba de Catálogo de Permissões (somente escopo interno) */}
      {!isClienteScope && activeTab === "catalogo" && (
        <motion.div
          key="aba-catalogo"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader data-tour="grupos-acesso-filtros" className="pb-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
                  <div className="relative w-full sm:w-80">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      type="search"
                      placeholder="Buscar por ID, descrição ou categoria..."
                      value={catalogoSearch}
                      onChange={(e) => setCatalogoSearch(e.target.value)}
                      className="pl-9 h-9 text-xs"
                    />
                  </div>

                  {/* Filtro por Diretoria */}
                  {dirAccess.hasAny && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setCatalogoFilterDiretoria("todas")}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                          catalogoFilterDiretoria === "todas"
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                            : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        )}
                      >
                        Todas Diretorias
                      </button>
                      {diretoriasPermitidasOpcoes.map((opt) => (
                        <button
                          key={opt.valor}
                          type="button"
                          onClick={() => setCatalogoFilterDiretoria(opt.valor)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                            catalogoFilterDiretoria === opt.valor
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                              : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          )}
                        >
                          {opt.rotulo}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Total: <strong>{catalogoPermissoesFiltradas.length}</strong> permissão(ões)
                </span>
              </div>

              {/* Filtro por Categoria */}
              {dirAccess.hasAny && categoriasCatalogo.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCatalogoFilterCategoria("todas")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                      catalogoFilterCategoria === "todas"
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    )}
                  >
                    Todas Categorias
                  </button>
                  {categoriasCatalogo.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatalogoFilterCategoria(cat)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                        catalogoFilterCategoria === cat
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </CardHeader>

            <CardContent className="pt-0">
              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">Carregando catálogo de permissões...</span>
                </div>
              ) : !dirAccess.hasAny ? (
                <div data-tour="grupos-acesso-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                  <Lock className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Visualização restrita por diretoria
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                    Para visualizar ou gerenciar permissões, é necessário possuir{" "}
                    <code className="font-mono font-semibold">permissoes_dips</code>{" "}
                    (Inteligência) e/ou{" "}
                    <code className="font-mono font-semibold">permissoes_dop</code>{" "}
                    (Operação). Permissões compartilhadas entre ambas as diretorias exigem ao menos uma das duas.
                  </p>
                </div>
              ) : catalogoVisivel.length === 0 ? (
                <div data-tour="grupos-acesso-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                  <Tag className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão cadastrada para sua diretoria
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                    Cadastre ações que os usuários podem executar no aplicativo (ex.: &ldquo;criar_usuario&rdquo;, &ldquo;aprovar_solicitacao&rdquo;).
                  </p>
                  <div className="flex items-center gap-3 mt-4">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenCreatePerm()}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Cadastrar Permissão
                    </Button>
                  </div>
                </div>
              ) : catalogoPermissoesFiltradas.length === 0 ? (
                <div data-tour="grupos-acesso-vazio" className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <Search className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão encontrada para a busca
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Tente ajustar o termo de pesquisa, a diretoria ou a categoria selecionada.
                  </p>
                </div>
              ) : (
                <div data-tour="grupos-acesso-tabela" className="space-y-6">
                  {diretoriasPermitidasOpcoes
                    .filter(
                      (opt) =>
                        catalogoFilterDiretoria === "todas" ||
                        catalogoFilterDiretoria === opt.valor
                    )
                    .map((opt) => {
                      const itensDiretoria = catalogoPermissoesFiltradas.filter(
                        (p) => p.diretoria === opt.valor
                      );
                      if (itensDiretoria.length === 0) return null;

                      const visual = getDiretoriaVisualConfig(opt.valor);
                      const DirIcon = visual.icon;

                      return (
                        <div
                          key={opt.valor}
                          className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden"
                        >
                          <div
                            className={cn(
                              "flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5",
                              visual.headerBgClass
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <DirIcon
                                className={cn("h-4 w-4", visual.iconClass)}
                              />
                              <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                                {opt.rotulo}
                              </span>
                              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-300">
                                {itensDiretoria.length} permissão(ões)
                              </span>
                            </div>

                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              Requer{" "}
                              <code className="font-mono font-semibold">
                                {opt.permissaoNecessaria}
                              </code>
                            </span>
                          </div>

                          <Table>
                            <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                              <TableRow>
                                <TableHead className="w-64">Identificador (ID)</TableHead>
                                <TableHead>O que o usuário pode fazer (Descrição)</TableHead>
                                <TableHead className="w-36">Categoria</TableHead>
                                <TableHead className="text-right w-36">Ações</TableHead>
                              </TableRow>
                            </TableHeader>

                            <TableBody>
                              {itensDiretoria.map((perm) => {
                                const isDeleting = deletingPermId === perm.id;
                                return (
                                  <TableRow key={perm.id}>
                                    {/* ID */}
                                    <TableCell className="align-middle">
                                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                                        {perm.id}
                                      </span>
                                    </TableCell>

                                    {/* Descrição */}
                                    <TableCell className="align-middle text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                      {perm.descricao}
                                    </TableCell>

                                    {/* Categoria */}
                                    <TableCell className="align-middle">
                                      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100/70 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                        {perm.categoria || "Geral"}
                                      </span>
                                    </TableCell>

                                    {/* Ações */}
                                    <TableCell className="text-right align-middle">
                                      <div className="inline-flex items-center justify-end gap-1.5">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => handleOpenEditPerm(perm)}
                                          title="Editar permissão"
                                          className="h-8 px-2.5 text-xs"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>

                                        <Button
                                          type="button"
                                          variant="destructive"
                                          size="sm"
                                          disabled={isDeleting}
                                          onClick={() => handleDeletePerm(perm)}
                                          title="Excluir permissão"
                                          className="h-8 px-2.5 text-xs"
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
                      );
                    })}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Sheet de Criação / Edição do Grupo (com abas internas) */}
      <GrupoAcessoSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        sheetSessionKey={sheetSessionKey}
        sheetMode={sheetMode}
        selectedGrupo={selectedGrupo}
        activeTab={sheetTab}
        onChangeActiveTab={setSheetTab}
        isClienteScope={isClienteScope}
        tiposInternos={TIPOS_INTERNOS}
        nome={nome}
        onChangeNome={setNome}
        descricao={descricao}
        onChangeDescricao={setDescricao}
        diretoria={diretoria}
        onChangeDiretoria={setDiretoria}
        opcoesDiretorias={opcoesDiretorias}
        tipoInterno={tipoInterno}
        onChangeTipoInterno={setTipoInterno}
        dirAccess={dirAccess}
        menuSectionsPorDiretoria={menuSectionsPorDiretoria}
        permissoes={permissoes}
        onToggleRota={handleToggleRota}
        onToggleBatchRoutes={toggleRouteIdsBatch}
        onApplyCopiedRoutes={handleApplyCopiedRoutes}
        outrosGrupos={outrosGrupos}
        grupoPermDiretoriaFilter={grupoPermDiretoriaFilter}
        onChangeDiretoriaFilter={setGrupoPermDiretoriaFilter}
        usuariosDisponiveis={usuariosDisponiveis}
        membros={membros}
        membrosClienteSelectOptions={membrosClienteSelectOptions}
        onToggleMembro={handleToggleMembro}
        onToggleBatchMembers={handleToggleBatchMembers}
        onClearAllMembers={handleClearAllMembers}
        initialSnapshot={initialSheetSnapshot}
        submitting={submitting}
        onSubmit={handleSubmitSheet}
      />

      {/* Sheet de Permissões Individuais do Usuário */}
      <Sheet open={userSheetOpen} onOpenChange={setUserSheetOpen}>
        <SheetContent onClose={() => setUserSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <KeyRound className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-400" />
                Permissões Individuais
              </div>
              <SheetTitle>
                {selectedUserForPerms?.nome || selectedUserForPerms?.email || "Usuário"}
              </SheetTitle>
              <SheetDescription>
                Personalize os módulos e rotas autorizados diretamente no documento do usuário no Firestore como um mapa booleano.
              </SheetDescription>
            </SheetHeader>

            {/* Cartão de Resumo do Usuário */}
            {selectedUserForPerms && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 truncate">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {(selectedUserForPerms.nome || selectedUserForPerms.email || "U")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div className="truncate">
                      <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                        {selectedUserForPerms.nome || selectedUserForPerms.email}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {selectedUserForPerms.email}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {selectedUserForPerms.tipoUsuario === "interno" ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        <Shield className="h-2.5 w-2.5" />
                        Interno
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">
                        <Building className="h-2.5 w-2.5" />
                        Cliente
                      </span>
                    )}
                  </div>
                </div>

                {/* Grupo de Acesso Vinculado */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/80 pt-3 text-xs dark:border-zinc-800/80">
                  <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
                    <ShieldCheck className="h-3.5 w-3.5 text-zinc-500" />
                    <span>Grupo:</span>
                    <strong className="text-zinc-900 dark:text-zinc-100">
                      {selectedUserForPerms.grupoAcessoNome || "Nenhum grupo vinculado"}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            <form
              id="usuario-permissoes-form"
              onSubmit={handleSaveUserPermissions}
              className="space-y-4"
            >
              {/* Barra de Ações Rápidas */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <Label className="text-sm font-semibold">
                      Ações Permitidas no Sistema
                    </Label>
                    <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {userActivePermsCount} de {catalogoVisivel.length} ativas
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Defina individualmente por diretoria o que este usuário tem autorização para realizar.
                  </p>
                </div>

                {dirAccess.hasAny && (
                  <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                    {permissoesUsuarioSheet.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleToggleAllUserPerms}
                        className="h-7 text-xs"
                      >
                        {permissoesUsuarioSheet.every((p) =>
                          Boolean(userPermissoesMap[p.id])
                        )
                          ? "Desmarcar Visíveis"
                          : "Habilitar Visíveis"}
                      </Button>
                    )}
                    {!isClienteScope && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenCreatePerm()}
                        className="h-7 text-xs gap-1 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
                      >
                        <Plus className="h-3 w-3" />
                        Nova Ação
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Filtro por Diretoria no modal do usuário */}
              {dirAccess.hasAny && diretoriasPermitidasOpcoes.length > 1 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setUserPermDiretoriaFilter("todas")}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                      userPermDiretoriaFilter === "todas"
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                        : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                    )}
                  >
                    Todas Diretorias
                  </button>
                  {diretoriasPermitidasOpcoes.map((opt) => (
                    <button
                      key={opt.valor}
                      type="button"
                      onClick={() => setUserPermDiretoriaFilter(opt.valor)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                        userPermDiretoriaFilter === opt.valor
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-900"
                      )}
                    >
                      {opt.rotulo}
                    </button>
                  ))}
                </div>
              )}

              {/* Busca de permissões no modal */}
              {dirAccess.hasAny && catalogoVisivel.length > 4 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder="Filtrar ações por nome ou ID..."
                    value={userPermSearch}
                    onChange={(e) => setUserPermSearch(e.target.value)}
                    className="pl-8 h-8 text-xs bg-white dark:bg-zinc-950"
                  />
                </div>
              )}

              {/* Lista de Permissões de Ação separadas por Diretoria e Categoria */}
              {!dirAccess.hasAny ? (
                <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800 space-y-2">
                  <Lock className="h-7 w-7 text-zinc-400 mx-auto" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Visualização restrita por diretoria
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                    Para visualizar ou gerenciar permissões individuais, é necessário ter{" "}
                    <code className="font-mono font-semibold">permissoes_dips</code>{" "}
                    (Inteligência) e/ou{" "}
                    <code className="font-mono font-semibold">permissoes_dop</code>{" "}
                    (Operação).
                  </p>
                </div>
              ) : catalogoVisivel.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800 space-y-2">
                  <Tag className="h-7 w-7 text-zinc-400 mx-auto" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão cadastrada para sua diretoria
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                    {isClienteScope
                      ? "Cadastre uma nova permissão em Gerência > Pessoas > Acessos e Permissões para atribuí-la ao usuário."
                      : "Cadastre uma nova permissão no catálogo do sistema para atribuí-la ao usuário."}
                  </p>
                  {!isClienteScope && (
                    <div className="pt-2 flex items-center justify-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleOpenCreatePerm()}
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Cadastrar Ação
                      </Button>
                    </div>
                  )}
                </div>
              ) : permissoesUsuarioSheet.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400">
                  Nenhuma ação encontrada para o filtro atual.
                </div>
              ) : (
                <div className="space-y-5 pt-1">
                  {diretoriasPermitidasOpcoes
                    .filter(
                      (opt) =>
                        userPermDiretoriaFilter === "todas" ||
                        userPermDiretoriaFilter === opt.valor
                    )
                    .map((opt) => {
                      const itensDiretoria = permissoesUsuarioSheet.filter(
                        (p) => p.diretoria === opt.valor
                      );
                      if (itensDiretoria.length === 0) return null;

                      const visual = getDiretoriaVisualConfig(opt.valor);
                      const DirIcon = visual.icon;
                      const allDirActive = itensDiretoria.every((p) =>
                        Boolean(userPermissoesMap[p.id])
                      );
                      const activeInDir = itensDiretoria.filter((p) =>
                        Boolean(userPermissoesMap[p.id])
                      ).length;

                      const categoriasNaDiretoria = Array.from(
                        new Set(
                          itensDiretoria.map((p) => p.categoria || "Geral")
                        )
                      );

                      return (
                        <div
                          key={opt.valor}
                          className="rounded-xl border border-zinc-200/90 bg-zinc-50/40 dark:border-zinc-800/90 dark:bg-zinc-900/20 overflow-hidden"
                        >
                          {/* Cabeçalho da Diretoria */}
                          <div
                            className={cn(
                              "flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5",
                              visual.headerBgClass
                            )}
                          >
                            <div className="flex items-center gap-2">
                              <DirIcon
                                className={cn("h-4 w-4", visual.iconClass)}
                              />
                              <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                                {opt.rotulo}
                              </span>
                              <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-300">
                                {activeInDir}/{itensDiretoria.length} ativas
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                handleToggleCategoryUserPerms(itensDiretoria)
                              }
                              className="text-[11px] font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              {allDirActive
                                ? "Desmarcar diretoria"
                                : "Marcar diretoria"}
                            </button>
                          </div>

                          <div className="space-y-3 p-3">
                            {categoriasNaDiretoria.map((categoria) => {
                              const itens = itensDiretoria.filter(
                                (p) => (p.categoria || "Geral") === categoria
                              );
                              const allCatActive = itens.every((p) =>
                                Boolean(userPermissoesMap[p.id])
                              );

                              return (
                                <div
                                  key={`${opt.valor}-${categoria}`}
                                  className="rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs dark:border-zinc-800/90 dark:bg-zinc-950 space-y-2.5"
                                >
                                  {/* Cabeçalho da Categoria */}
                                  <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800/70">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                                        {categoria}
                                      </span>
                                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                                        {
                                          itens.filter((p) =>
                                            Boolean(userPermissoesMap[p.id])
                                          ).length
                                        }
                                        /{itens.length} ativas
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleCategoryUserPerms(itens)
                                      }
                                      className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                                    >
                                      {allCatActive
                                        ? "Desmarcar todas"
                                        : "Marcar todas"}
                                    </button>
                                  </div>

                                  {/* Itens da Categoria */}
                                  <div className="space-y-1.5">
                                    {itens.map((perm) => {
                                      const isAtiva = Boolean(
                                        userPermissoesMap[perm.id]
                                      );
                                      return (
                                        <button
                                          key={perm.id}
                                          type="button"
                                          onClick={() =>
                                            handleToggleUserPerm(perm.id)
                                          }
                                          className={cn(
                                            "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-all cursor-pointer select-none",
                                            isAtiva
                                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                                              : "border-zinc-200/80 bg-zinc-50/50 text-zinc-700 hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:bg-zinc-900/80"
                                          )}
                                        >
                                          <div className="space-y-1 truncate">
                                            <p className="text-xs font-semibold leading-tight truncate">
                                              {perm.descricao}
                                            </p>
                                            <div className="flex items-center gap-2">
                                              <span
                                                className={cn(
                                                  "font-mono text-[10px] px-1.5 py-0.5 rounded",
                                                  isAtiva
                                                    ? "bg-zinc-800 text-zinc-200 dark:bg-zinc-200 dark:text-zinc-800"
                                                    : "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                                                )}
                                              >
                                                {perm.id}
                                              </span>
                                              <span
                                                className={cn(
                                                  "text-[10px]",
                                                  isAtiva
                                                    ? "text-zinc-300 dark:text-zinc-700"
                                                    : "text-zinc-400 dark:text-zinc-500"
                                                )}
                                              >
                                                {isAtiva
                                                  ? "Acesso liberado"
                                                  : "Acesso bloqueado"}
                                              </span>
                                            </div>
                                          </div>

                                          {/* Checkbox Indicador */}
                                          <div
                                            className={cn(
                                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                                              isAtiva
                                                ? "border-zinc-50 bg-zinc-50 text-zinc-950 dark:border-zinc-950 dark:bg-zinc-950 dark:text-zinc-50"
                                                : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                                            )}
                                          >
                                            {isAtiva && (
                                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                                            )}
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </form>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setUserSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="usuario-permissoes-form"
              disabled={savingUserPerms || !dirAccess.hasAny}
            >
              {savingUserPerms ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Salvar Permissões
                </>
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Sheet de Cadastro e Edição de Permissão no Catálogo (somente escopo interno) */}
      {!isClienteScope && (
      <Sheet open={permSheetOpen} onOpenChange={setPermSheetOpen}>
        <SheetContent onClose={() => setPermSheetOpen(false)} className="lg:w-[460px]">
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <Tag className="h-3.5 w-3.5" />
                {permSheetMode === "create" ? "Nova Permissão" : "Editar Permissão"}
              </div>
              <SheetTitle>
                {permSheetMode === "create"
                  ? "Cadastrar Ação no Sistema"
                  : `Editar Permissão: ${permId}`}
              </SheetTitle>
              <SheetDescription>
                Defina o identificador técnico e a descrição do que o usuário tem autorização para fazer dentro do aplicativo.
              </SheetDescription>
            </SheetHeader>

            <form
              id="catalogo-permissao-form"
              onSubmit={handleSubmitPerm}
              className="space-y-4 pt-1"
            >
              <div className="space-y-2">
                <Label htmlFor="perm-id">Identificador da Permissão (ID)</Label>
                <Input
                  id="perm-id"
                  type="text"
                  placeholder="Ex.: criar_usuario, aprovar_solicitacao, excluir_cliente"
                  required
                  disabled={permSheetMode === "edit"}
                  value={permId}
                  onChange={(e) => setPermId(e.target.value)}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Chave em minúsculas utilizada no mapa de controle do Firestore (ex.: &ldquo;criar_usuario&rdquo;).
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="perm-descricao">O que o usuário pode fazer (Descrição)</Label>
                <Input
                  id="perm-descricao"
                  type="text"
                  placeholder="Ex.: Permite cadastrar novos colaboradores no sistema"
                  required
                  value={permDescricao}
                  onChange={(e) => setPermDescricao(e.target.value)}
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Explicação humana e objetiva da capacidade autorizada.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="perm-categoria">Categoria / Módulo</Label>
                <Input
                  id="perm-categoria"
                  type="text"
                  placeholder="Ex.: Usuários, Clientes, Equipes, Solicitações, Geral"
                  value={permCategoria}
                  onChange={(e) => setPermCategoria(e.target.value)}
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Agrupa as permissões de forma organizada na interface.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Diretoria Responsável</Label>
                <div className="space-y-2">
                  {diretoriasPermitidasOpcoes.map((opt) => {
                    const active = permDiretoria === opt.valor;
                    const visual = getDiretoriaVisualConfig(opt.valor);
                    const DirIcon = visual.icon;
                    return (
                      <button
                        key={opt.valor}
                        type="button"
                        onClick={() => setPermDiretoria(opt.valor)}
                        className={cn(
                          "flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer",
                          active
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                            : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <div className="flex items-start gap-2.5">
                          <DirIcon className="h-4 w-4 mt-0.5 shrink-0 opacity-85" />
                          <div className="space-y-0.5">
                            <p className="text-xs font-bold leading-tight">
                              {opt.rotulo}
                            </p>
                            <p
                              className={cn(
                                "text-[11px] leading-snug",
                                active
                                  ? "text-zinc-300 dark:text-zinc-700"
                                  : "text-zinc-500 dark:text-zinc-400"
                              )}
                            >
                              {opt.descricao}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0",
                            active
                              ? "bg-zinc-800 text-zinc-200 dark:bg-zinc-200 dark:text-zinc-800"
                              : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                          )}
                        >
                          {opt.sigla}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>
          </div>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPermSheetOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="catalogo-permissao-form"
              disabled={submittingPerm || !dirAccess.hasAny}
            >
              {submittingPerm ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : permSheetMode === "create" ? (
                <>
                  <Plus className="h-4 w-4" />
                  Cadastrar Permissão
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      )}
    </div>
  );
}
