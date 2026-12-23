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
  Minus,
  Layers,
  KeyRound,
  Sparkles,
  Tag,
  DoorClosedCog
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
import { SIDEBAR_MENU } from "@/constants/sidebar-menu";
import {
  filterMenuForClientGroup,
  sanitizeClientGroupPermissoes,
} from "@/lib/client-access-routes";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const TIPOS_GRUPO = [
  {
    valor: "interno",
    rotulo: "Interno",
    descricao: "Colaboradores, analistas e lideranças da organização",
    icone: Shield,
  },
  {
    valor: "cliente",
    rotulo: "Cliente",
    descricao: "Contas e usuários vinculados a clientes corporativos",
    icone: Building,
  },
];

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

function collectSubtreeIds(node) {
  if (!node) return [];
  const ids = node.id ? [node.id] : [];
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      ids.push(...collectSubtreeIds(child));
    }
  }
  return ids;
}

function collectDescendantIds(node) {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.flatMap((child) => collectSubtreeIds(child));
}

function collectAllMenuIds(items) {
  return items.flatMap((item) => collectSubtreeIds(item));
}

export default function GruposAcessoPage() {
  const { apiFetch } = useApiAuth();
  const [grupos, setGrupos] = useState([]);
  const [auxiliares, setAuxiliares] = useState({
    diretorias: [],
    usuarios: [],
    catalogoPermissoes: [],
  });
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  // Navegação de Abas: "grupos" | "usuarios" | "catalogo"
  const [activeTab, setActiveTab] = useState("grupos");

  // Filtros da aba de Usuários
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userFilterTipo, setUserFilterTipo] = useState("todos"); // "todos" | "interno" | "cliente"

  // Estado da Sheet de Permissões do Usuário
  const [userSheetOpen, setUserSheetOpen] = useState(false);
  const [selectedUserForPerms, setSelectedUserForPerms] = useState(null);
  const [userPermissoesMap, setUserPermissoesMap] = useState({}); // { [id: string]: boolean }
  const [savingUserPerms, setSavingUserPerms] = useState(false);
  const [userPermSearch, setUserPermSearch] = useState("");

  // Filtros e estados do Catálogo de Permissões
  const [catalogoSearch, setCatalogoSearch] = useState("");
  const [catalogoFilterCategoria, setCatalogoFilterCategoria] = useState("todas");
  const [deletingPermId, setDeletingPermId] = useState(null);
  const [seedingDefault, setSeedingDefault] = useState(false);

  // Sheet de Cadastro/Edição de Permissão no Catálogo
  const [permSheetOpen, setPermSheetOpen] = useState(false);
  const [permSheetMode, setPermSheetMode] = useState("create"); // "create" | "edit"
  const [permId, setPermId] = useState("");
  const [permDescricao, setPermDescricao] = useState("");
  const [permCategoria, setPermCategoria] = useState("Geral");
  const [submittingPerm, setSubmittingPerm] = useState(false);

  // Estado da Sheet (Criação e Edição de Grupos)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedGrupo, setSelectedGrupo] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [diretoria, setDiretoria] = useState("");
  const [tipo, setTipo] = useState("interno"); // "interno" | "cliente"
  const [tipoInterno, setTipoInterno] = useState("operador"); // "operador" | "master"
  const [permissoes, setPermissoes] = useState([]);
  const [membros, setMembros] = useState([]); // array de UIDs selecionados
  const [membrosSearch, setMembrosSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Carrega os dados da API
  const carregarDados = useCallback(async () => {
    try {
      const response = await apiFetch("/api/gerencia/usuarios/grupos-acesso", {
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
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível consultar os grupos de acesso.",
      });
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarDados();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch("/api/gerencia/usuarios/grupos-acesso", {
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
  }, [apiFetch]);

  // Menu de rotas visível conforme o tipo de grupo (clientes só enxergam rotas liberadas ao Portal do Cliente)
  const menuVisivelParaTipo = useMemo(
    () =>
      tipo === "cliente"
        ? filterMenuForClientGroup(SIDEBAR_MENU)
        : SIDEBAR_MENU,
    [tipo]
  );

  // Lista de todos os IDs de permissões possíveis para o tipo selecionado
  const todasPermissoesIds = useMemo(
    () => collectAllMenuIds(menuVisivelParaTipo),
    [menuVisivelParaTipo]
  );

  // Opções de diretorias formatadas para o SearchableSelect
  const opcoesDiretorias = useMemo(() => {
    return auxiliares.diretorias.map((d) => ({
      value: d.id,
      label: d.nome,
    }));
  }, [auxiliares.diretorias]);

  // Usuários disponíveis para inserção, filtrados pelo tipo selecionado (interno ou cliente)
  const usuariosDisponiveis = useMemo(() => {
    return auxiliares.usuarios.filter((u) => {
      if (tipo === "interno") {
        return u.tipoUsuario === "interno";
      }
      return u.tipoUsuario === "cliente";
    });
  }, [auxiliares.usuarios, tipo]);

  // Usuários disponíveis filtrados pelo termo de busca dentro da Sheet
  const usuariosFiltradosSheet = useMemo(() => {
    const termo = membrosSearch.toLowerCase().trim();
    if (!termo) return usuariosDisponiveis;

    return usuariosDisponiveis.filter(
      (u) =>
        u.nome?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo) ||
        u.clienteNome?.toLowerCase().includes(termo)
    );
  }, [usuariosDisponiveis, membrosSearch]);

  // Lista de usuários para a aba de Permissões do Usuário
  const usuariosFiltradosAba = useMemo(() => {
    const termo = userSearchQuery.toLowerCase().trim();
    return auxiliares.usuarios.filter((u) => {
      if (userFilterTipo === "interno" && u.tipoUsuario !== "interno") return false;
      if (userFilterTipo === "cliente" && u.tipoUsuario !== "cliente") return false;

      if (!termo) return true;
      return (
        u.nome?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo) ||
        u.clienteNome?.toLowerCase().includes(termo) ||
        u.grupoAcessoNome?.toLowerCase().includes(termo)
      );
    });
  }, [auxiliares.usuarios, userSearchQuery, userFilterTipo]);

  // Total de permissões ativas no modal do usuário selecionado
  const userActivePermsCount = useMemo(() => {
    return Object.values(userPermissoesMap).filter(Boolean).length;
  }, [userPermissoesMap]);

  // Permissões cadastradas no catálogo filtradas por busca e categoria
  const catalogoPermissoesFiltradas = useMemo(() => {
    const termo = catalogoSearch.toLowerCase().trim();
    const lista = auxiliares.catalogoPermissoes || [];
    return lista.filter((p) => {
      if (catalogoFilterCategoria !== "todas" && p.categoria !== catalogoFilterCategoria) {
        return false;
      }
      if (!termo) return true;
      return (
        p.id?.toLowerCase().includes(termo) ||
        p.descricao?.toLowerCase().includes(termo) ||
        p.categoria?.toLowerCase().includes(termo)
      );
    });
  }, [auxiliares.catalogoPermissoes, catalogoSearch, catalogoFilterCategoria]);

  // Lista de categorias distintas presentes no catálogo
  const categoriasCatalogo = useMemo(() => {
    const cats = new Set(["Geral"]);
    (auxiliares.catalogoPermissoes || []).forEach((p) => {
      if (p.categoria) cats.add(p.categoria);
    });
    return Array.from(cats);
  }, [auxiliares.catalogoPermissoes]);

  // Permissões exibidas dentro da Sheet do Usuário (com busca local)
  const permissoesUsuarioSheet = useMemo(() => {
    const termo = userPermSearch.toLowerCase().trim();
    const lista = auxiliares.catalogoPermissoes || [];
    if (!termo) return lista;
    return lista.filter(
      (p) =>
        p.id?.toLowerCase().includes(termo) ||
        p.descricao?.toLowerCase().includes(termo) ||
        p.categoria?.toLowerCase().includes(termo)
    );
  }, [auxiliares.catalogoPermissoes, userPermSearch]);

  // Abertura da Sheet de Permissões do Usuário
  const handleOpenUserPermissions = (user) => {
    setSelectedUserForPerms(user);
    setUserPermSearch("");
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

  // Alterna todas as permissões cadastradas para o usuário
  const handleToggleAllUserPerms = () => {
    const catalogo = auxiliares.catalogoPermissoes || [];
    const isAllActive =
      catalogo.length > 0 &&
      catalogo.every((p) => Boolean(userPermissoesMap[p.id]));

    setUserPermissoesMap((prev) => {
      const next = { ...prev };
      catalogo.forEach((p) => {
        next[p.id] = !isAllActive;
      });
      return next;
    });
  };

  // Alterna todas as permissões de uma categoria específica para o usuário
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
  const handleOpenCreatePerm = (categoriaInicial = "Geral") => {
    setPermSheetMode("create");
    setPermId("");
    setPermDescricao("");
    setPermCategoria(categoriaInicial || "Geral");
    setPermSheetOpen(true);
  };

  // Abertura do formulário de edição de permissão no catálogo
  const handleOpenEditPerm = (perm) => {
    setPermSheetMode("edit");
    setPermId(perm.id);
    setPermDescricao(perm.descricao || "");
    setPermCategoria(perm.categoria || "Geral");
    setPermSheetOpen(true);
  };

  // Submissão de permissão no catálogo
  const handleSubmitPerm = async (e) => {
    e.preventDefault();
    setSubmittingPerm(true);
    try {
      const isCreate = permSheetMode === "create";
      const url = "/api/gerencia/usuarios/grupos-acesso/catalogo-permissoes";
      const method = isCreate ? "POST" : "PATCH";

      const response = await apiFetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: permId,
          descricao: permDescricao,
          categoria: permCategoria,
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
          description: `A permissão "${permId}" está disponível para atribuição.`,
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
              ? { ...p, descricao: permDescricao, categoria: permCategoria }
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
    const confirmou = window.confirm(
      `Deseja realmente remover a permissão "${perm.id}" do catálogo do sistema?`
    );
    if (!confirmou) return;

    setDeletingPermId(perm.id);
    try {
      const response = await apiFetch(
        `/api/gerencia/usuarios/grupos-acesso/catalogo-permissoes?id=${encodeURIComponent(
          perm.id
        )}`,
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

  // Semear sugestões padrão no catálogo
  const handleSeedDefaultPerms = async () => {
    setSeedingDefault(true);
    try {
      const response = await apiFetch(
        "/api/gerencia/usuarios/grupos-acesso/catalogo-permissoes",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "seed_default" }),
        }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar sugestões", {
          description: data.error,
        });
        setSeedingDefault(false);
        return;
      }

      toast.success("Catálogo populado", {
        description: data.message || "Permissões sugeridas adicionadas com sucesso.",
      });

      carregarDados();
    } catch {
      toast.error("Erro de conexão");
    } finally {
      setSeedingDefault(false);
    }
  };

  // Salva permissões do usuário no Firestore
  const handleSaveUserPermissions = async (e) => {
    e.preventDefault();
    if (!selectedUserForPerms?.uid) return;

    setSavingUserPerms(true);
    try {
      const response = await apiFetch(
        "/api/gerencia/usuarios/grupos-acesso/permissoes-usuario",
        {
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
    setTipo("interno");
    setTipoInterno("operador");
    setPermissoes([]);
    setMembros([]);
    setMembrosSearch("");
    setSheetOpen(true);
  };

  // Abertura para edição de grupo
  const handleOpenEditSheet = (grupo) => {
    setSheetMode("edit");
    setSelectedGrupo(grupo);
    setNome(grupo.nome || "");
    setDescricao(grupo.descricao || "");
    setDiretoria(grupo.diretoria || "");
    setTipo(grupo.tipo || "interno");
    setTipoInterno(grupo.tipoInterno || "operador");
    const initialPerms = Array.isArray(grupo.permissoes) ? grupo.permissoes : [];
    setPermissoes(
      grupo.tipo === "cliente"
        ? sanitizeClientGroupPermissoes(initialPerms)
        : initialPerms
    );
    setMembros(Array.isArray(grupo.membros) ? grupo.membros : []);
    setMembrosSearch("");
    setSheetOpen(true);
  };

  // Quando o tipo muda (interno <-> cliente), limpa os membros e rotas incompatíveis com o novo tipo
  const handleChangeTipo = (novoTipo) => {
    setTipo(novoTipo);
    if (novoTipo === "interno" && !tipoInterno) {
      setTipoInterno("operador");
    }
    if (novoTipo === "cliente") {
      setPermissoes((prev) => sanitizeClientGroupPermissoes(prev));
    }
    // Mantém apenas membros que sejam compatíveis com o novo tipo selecionado
    setMembros((prevMembros) => {
      const uidsValidosNovoTipo = new Set(
        auxiliares.usuarios
          .filter((u) => (novoTipo === "interno" ? u.tipoUsuario === "interno" : u.tipoUsuario === "cliente"))
          .map((u) => u.uid)
      );
      return prevMembros.filter((uid) => uidsValidosNovoTipo.has(uid));
    });
  };

  // Alterna qualquer rota ou subrota em cascata (seleciona/desmarca descendentes e ajusta ancestrais)
  const handleToggleRota = (node, ancestors = []) => {
    const subtreeIds = collectSubtreeIds(node);
    const isAllSelected = subtreeIds.every((id) => permissoes.includes(id));

    setPermissoes((prev) => {
      if (isAllSelected) {
        const toRemove = new Set(subtreeIds);
        const nextSet = new Set(prev.filter((id) => !toRemove.has(id)));

        // Remove ancestrais que ficaram sem nenhuma subrota selecionada
        for (let i = ancestors.length - 1; i >= 0; i--) {
          const ancestor = ancestors[i];
          const hasSelectedChild = (ancestor.children || []).some((child) =>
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

  // Marcar ou desmarcar todas as permissões
  const todasPermissoesSelecionadas =
    todasPermissoesIds.length > 0 &&
    todasPermissoesIds.every((id) => permissoes.includes(id));

  const handleToggleTodasPermissoes = () => {
    if (todasPermissoesSelecionadas) {
      setPermissoes([]);
    } else {
      setPermissoes(todasPermissoesIds);
    }
  };

  // Alterna inclusão de membro
  const handleToggleMembro = (uid) => {
    setMembros((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  // Selecionar todos os usuários filtrados na Sheet
  const handleSelectAllFilteredMembers = () => {
    const uidsFiltrados = usuariosFiltradosSheet.map((u) => u.uid);
    setMembros((prev) => {
      const combined = new Set([...prev, ...uidsFiltrados]);
      return Array.from(combined);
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
      tipo,
      tipoInterno: tipo === "interno" ? tipoInterno : null,
      permissoes,
      membros,
    };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/usuarios/grupos-acesso", {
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

        setGrupos((prev) => [novoGrupo, ...prev]);
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedGrupo) {
        const response = await apiFetch("/api/gerencia/usuarios/grupos-acesso", {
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
        setGrupos((prev) =>
          prev.map((g) =>
            g.id === selectedGrupo.id
              ? {
                  ...g,
                  ...payload,
                  diretoriaNome: dirObj ? dirObj.nome : g.diretoriaNome,
                  quantidadeMembros: membros.length,
                }
              : g
          )
        );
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
        `/api/gerencia/usuarios/grupos-acesso?id=${encodeURIComponent(grupo.id)}`,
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
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <Link
              href="/gerencia/usuarios/internos"
              className="hover:underline flex items-center gap-1 text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <ArrowLeft className="h-3 w-3" />
              Usuários
            </Link>
            <span>&bull;</span>
            <span>Grupos de Acesso</span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <DoorClosedCog className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Grupos de Acesso
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Parametrize perfis de permissão, regras por diretoria e vincule colaboradores internos ou clientes aos grupos institucionais.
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

          {activeTab === "grupos" && (
            <Button type="button" onClick={handleOpenCreateSheet}>
              <Plus className="h-4 w-4" />
              Cadastrar Grupo
            </Button>
          )}

          {activeTab === "catalogo" && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSeedDefaultPerms}
                disabled={seedingDefault}
                className="text-xs"
              >
                {seedingDefault ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 mr-1 text-amber-500" />
                )}
                Sugestões Padrão
              </Button>
              <Button type="button" onClick={() => handleOpenCreatePerm()}>
                <Plus className="h-4 w-4" />
                Nova Permissão
              </Button>
            </div>
          )}

          {activeTab === "usuarios" && (
            <Button
              type="button"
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
      <div className="flex border-b border-zinc-200 dark:border-zinc-800 gap-6">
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
            {(auxiliares.catalogoPermissoes || []).length}
          </span>
        </button>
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
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder="Buscar por nome, diretoria ou tipo..."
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
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <ShieldCheck className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Nenhum grupo de acesso encontrado
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Clique em &ldquo;Cadastrar Grupo&rdquo; para criar o primeiro perfil de permissão.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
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
                                {g.tipo === "interno" ? (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                    <Shield className="h-2.5 w-2.5" />
                                    Interno &bull; {g.tipoInterno === "master" ? "Master" : "Operador"}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">
                                    <Building className="h-2.5 w-2.5" />
                                    Cliente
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
                            <div className="space-y-0.5">
                              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                {g.permissoes?.length || 0} permissão(ões)
                              </span>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {g.permissoes?.length === 0
                                  ? "Sem módulos autorizados"
                                  : g.permissoes?.slice(0, 3).join(", ") +
                                    (g.permissoes?.length > 3
                                      ? ` (+${g.permissoes.length - 3})`
                                      : "")}
                              </p>
                            </div>
                          </TableCell>

                          {/* Quantidade de Membros */}
                          <TableCell className="text-center align-top">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                              <Users className="h-3 w-3 text-zinc-500" />
                              {g.quantidadeMembros || 0}
                            </span>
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
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
                  <div className="relative w-full sm:w-80">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <Input
                      type="search"
                      placeholder="Buscar por nome, email, cargo ou cliente..."
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      className="pl-9 h-9 text-xs"
                    />
                  </div>

                  {/* Filtro por Tipo de Usuário */}
                  <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setUserFilterTipo("todos")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        userFilterTipo === "todos"
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                      )}
                    >
                      Todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserFilterTipo("interno")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        userFilterTipo === "interno"
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                      )}
                    >
                      Internos
                    </button>
                    <button
                      type="button"
                      onClick={() => setUserFilterTipo("cliente")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        userFilterTipo === "cliente"
                          ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50"
                          : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                      )}
                    >
                      Clientes
                    </button>
                  </div>
                </div>

                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Total: <strong>{usuariosFiltradosAba.length}</strong> usuário(s)
                </span>
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">Carregando permissões dos usuários...</span>
                </div>
              ) : usuariosFiltradosAba.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <KeyRound className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhum usuário encontrado
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Tente ajustar o filtro por tipo ou a busca textual.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                      <TableRow>
                        <TableHead className="w-1/3">Colaborador / Usuário</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Grupo Vinculado</TableHead>
                        <TableHead>Permissões Ativas</TableHead>
                        <TableHead className="text-right w-44">Ações</TableHead>
                      </TableRow>
                    </TableHeader>

                    <TableBody>
                      {usuariosFiltradosAba.map((u) => {
                        const activeKeys =
                          u.permissoes && typeof u.permissoes === "object"
                            ? Object.keys(u.permissoes).filter((k) =>
                                Boolean(u.permissoes[k])
                              )
                            : Array.isArray(u.permissoes)
                            ? u.permissoes
                            : [];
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

                            {/* Tipo */}
                            <TableCell className="align-top">
                              {u.tipoUsuario === "interno" ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                  <Shield className="h-2.5 w-2.5" />
                                  Interno
                                </span>
                              ) : (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">
                                    <Building className="h-2.5 w-2.5" />
                                    Cliente
                                  </span>
                                  {u.clienteNome && (
                                    <p
                                      className="text-xs font-medium"
                                      style={{ color: u.clienteCor || undefined }}
                                    >
                                      {u.clienteNome}
                                    </p>
                                  )}
                                </div>
                              )}
                            </TableCell>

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
                              {activeCount === 0 ? (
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
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Aba de Catálogo de Permissões */}
      {activeTab === "catalogo" && (
        <motion.div
          key="aba-catalogo"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
            <CardHeader className="pb-4">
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

                  {/* Filtro por Categoria */}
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
                      Todas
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
                </div>

                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Total: <strong>{catalogoPermissoesFiltradas.length}</strong> permissão(ões)
                </span>
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              {loadingList ? (
                <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="text-xs">Carregando catálogo de permissões...</span>
                </div>
              ) : (auxiliares.catalogoPermissoes || []).length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800 px-4">
                  <Tag className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão cadastrada no catálogo
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-md">
                    Cadastre ações que os usuários podem executar no aplicativo (ex.: &ldquo;criar_usuario&rdquo;, &ldquo;aprovar_solicitacao&rdquo;), ou carregue as sugestões padrão.
                  </p>
                  <div className="flex items-center gap-3 mt-4">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSeedDefaultPerms}
                      disabled={seedingDefault}
                    >
                      {seedingDefault ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-1" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-1 text-amber-500" />
                      )}
                      Carregar Sugestões Padrão
                    </Button>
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
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                  <Search className="h-8 w-8 text-zinc-400 mb-2" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão encontrada para a busca
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Tente ajustar o termo de pesquisa ou a categoria selecionada.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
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
                      {catalogoPermissoesFiltradas.map((perm) => {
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
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Sheet de Criação / Edição do Grupo (Ocupa metade da tela em desktop) */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                {sheetMode === "create" ? "Novo Grupo" : "Edição de Perfil"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? "Cadastrar Novo Grupo de Acesso"
                  : `Editar Grupo: ${selectedGrupo?.nome}`}
              </SheetTitle>
              <SheetDescription>
                Configure os dados do grupo, diretoria correspondente, módulos autorizados e vincule os usuários do perfil.
              </SheetDescription>
            </SheetHeader>

            <form
              id="grupo-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-6 pt-2"
            >
              {/* DADOS BÁSICOS */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="grupo-nome">Nome do Grupo</Label>
                  <Input
                    id="grupo-nome"
                    type="text"
                    placeholder="Ex.: Operação Inteligência, Coordenadores, Clientes Master..."
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="grupo-descricao">Descrição</Label>
                  <Input
                    id="grupo-descricao"
                    type="text"
                    placeholder="Breve resumo da finalidade e público deste grupo..."
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                  />
                </div>

                {/* Diretoria */}
                <div className="space-y-2">
                  <Label htmlFor="grupo-diretoria">Diretoria</Label>
                  <SearchableSelect
                    id="grupo-diretoria"
                    value={diretoria}
                    onValueChange={(val) => setDiretoria(val || "")}
                    options={opcoesDiretorias}
                    placeholder="Selecione a diretoria..."
                    searchPlaceholder="Buscar diretoria..."
                    emptyMessage="Nenhuma diretoria cadastrada."
                  />
                </div>
              </div>

              {/* TIPO DE GRUPO: INTERNO OU CLIENTE */}
              <div className="space-y-2.5">
                <Label>Tipo de Grupo</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {TIPOS_GRUPO.map((item) => {
                    const active = tipo === item.valor;
                    const Icone = item.icone;
                    return (
                      <button
                        key={item.valor}
                        type="button"
                        onClick={() => handleChangeTipo(item.valor)}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                          active
                            ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                            : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        )}
                      >
                        <div className="flex w-full items-center justify-between mb-1">
                          <span className="text-xs font-bold uppercase tracking-wider">
                            {item.rotulo}
                          </span>
                          <Icone className="h-4 w-4 opacity-80" />
                        </div>
                        <span
                          className={cn(
                            "text-[11px] leading-snug",
                            active
                              ? "text-zinc-300 dark:text-zinc-700"
                              : "text-zinc-500 dark:text-zinc-400"
                          )}
                        >
                          {item.descricao}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SUBTIPO INTERNO (SOMENTE SE TIPO FOR INTERNO) */}
              {tipo === "interno" && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40"
                >
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">
                      Tipo Interno
                    </Label>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Defina o nível de operação interno dentro deste perfil.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {TIPOS_INTERNOS.map((sub) => {
                      const active = tipoInterno === sub.valor;
                      const Icone = sub.icone;
                      return (
                        <button
                          key={sub.valor}
                          type="button"
                          onClick={() => setTipoInterno(sub.valor)}
                          className={cn(
                            "flex flex-col items-start rounded-lg border p-3 text-left transition-all cursor-pointer",
                            active
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-2xs"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                          )}
                        >
                          <div className="flex w-full items-center justify-between mb-0.5">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              {sub.rotulo}
                            </span>
                            <Icone className="h-3.5 w-3.5 opacity-80" />
                          </div>
                          <span
                            className={cn(
                              "text-[10px] leading-snug",
                              active
                                ? "text-zinc-300 dark:text-zinc-700"
                                : "text-zinc-500 dark:text-zinc-400"
                            )}
                          >
                            {sub.descricao}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* PERMISSÕES HIERÁRQUICAS (DESENHO VERTICAL DE ROTAS E SUBROTAS) */}
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-200/70 pb-3 dark:border-zinc-800/70">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                      <Label className="text-sm font-semibold">
                        {tipo === "cliente"
                          ? "Permissões do Portal do Cliente"
                          : "Permissões de Rotas do Sistema"}
                      </Label>
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {permissoes.length} selecionada(s)
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {tipo === "cliente"
                        ? "Exibindo exclusivamente os módulos permitidos para contas de cliente (Portal de Tickets, Webmonitoramento e Sindicâncias). Rotas internas administrativas ficam bloqueadas automaticamente."
                        : "Estrutura vertical com cascata: marque a rota principal para selecionar as subrotas automaticamente, ou ajuste-as individualmente."}
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToggleTodasPermissoes}
                    className="h-7 text-xs self-start sm:self-auto shrink-0"
                  >
                    {todasPermissoesSelecionadas
                      ? "Desmarcar Todas"
                      : "Selecionar Todas"}
                  </Button>
                </div>

                {/* Lista Vertical de Módulos / Rotas */}
                <div className="space-y-4 pt-1">
                  {menuVisivelParaTipo.map((grupo) => {
                    const children = grupo.children || [];
                    const hasChildren = children.length > 0;
                    const descendantIds = collectDescendantIds(grupo);
                    const selectedDescendantsCount = descendantIds.filter((id) =>
                      permissoes.includes(id)
                    ).length;
                    const isAllSelected = hasChildren
                      ? selectedDescendantsCount === descendantIds.length &&
                        permissoes.includes(grupo.id)
                      : permissoes.includes(grupo.id);
                    const isSomeSelected =
                      !isAllSelected &&
                      (selectedDescendantsCount > 0 || permissoes.includes(grupo.id));

                    const GrupoIcone = grupo.icon || Layers;

                    const renderSubrotaNode = (node, ancestors) => {
                      const nodeChildren = node.children || [];
                      const nodeHasChildren = nodeChildren.length > 0;
                      const nodeDescendantIds = nodeHasChildren
                        ? collectDescendantIds(node)
                        : [];
                      const nodeSelectedCount = nodeHasChildren
                        ? nodeDescendantIds.filter((id) =>
                            permissoes.includes(id)
                          ).length
                        : 0;
                      const isNodeAllSelected = nodeHasChildren
                        ? nodeSelectedCount === nodeDescendantIds.length &&
                          permissoes.includes(node.id)
                        : permissoes.includes(node.id);
                      const isNodeSomeSelected =
                        nodeHasChildren &&
                        !isNodeAllSelected &&
                        (nodeSelectedCount > 0 || permissoes.includes(node.id));
                      const SubIcone = node.icon || KeyRound;

                      return (
                        <div key={node.id} className="space-y-1.5">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => handleToggleRota(node, ancestors)}
                            className={cn(
                              "relative flex items-center justify-between gap-3 rounded-lg border p-2.5 text-left text-xs transition-all cursor-pointer select-none",
                              isNodeAllSelected
                                ? "border-zinc-900 bg-zinc-100 font-semibold text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 shadow-2xs"
                                : isNodeSomeSelected
                                ? "border-zinc-400 bg-zinc-100/80 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900/70 dark:text-zinc-100"
                                : "border-zinc-200/80 bg-zinc-50/50 text-zinc-700 hover:bg-zinc-100/80 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-300 dark:hover:bg-zinc-900/60"
                            )}
                          >
                            {/* Traço conector horizontal da árvore */}
                            <div className="pointer-events-none absolute -left-[18px] top-1/2 h-px w-3 bg-zinc-300 dark:bg-zinc-700" />

                            <div className="flex items-center gap-2.5 truncate">
                              <SubIcone className="h-3.5 w-3.5 shrink-0 opacity-80" />
                              <div className="truncate">
                                <div className="flex items-center gap-2">
                                  <p className="font-medium leading-none truncate">
                                    {node.label}
                                  </p>
                                  {nodeHasChildren && (
                                    <span
                                      className={cn(
                                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                                        isNodeAllSelected
                                          ? "bg-zinc-900 text-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                          : isNodeSomeSelected
                                          ? "border border-amber-500/30 bg-amber-500/20 text-amber-700 dark:text-amber-400"
                                          : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                                      )}
                                    >
                                      {nodeSelectedCount}/{nodeDescendantIds.length}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono mt-0.5 font-normal truncate">
                                  {node.href}
                                </p>
                              </div>
                            </div>

                            {/* Checkbox da Subrota */}
                            <div
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                                isNodeAllSelected
                                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                  : isNodeSomeSelected
                                  ? "border-amber-600 bg-amber-500 text-white"
                                  : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                              )}
                            >
                              {isNodeAllSelected ? (
                                <Check className="h-3 w-3 stroke-[2.5]" />
                              ) : isNodeSomeSelected ? (
                                <Minus className="h-3 w-3 stroke-[3]" />
                              ) : null}
                            </div>
                          </div>

                          {nodeHasChildren && (
                            <div className="relative ml-4 border-l-2 border-zinc-200 pl-4 py-1 space-y-1.5 dark:border-zinc-800">
                              {nodeChildren.map((child) =>
                                renderSubrotaNode(child, [...ancestors, node])
                              )}
                            </div>
                          )}
                        </div>
                      );
                    };

                    return (
                      <div
                        key={grupo.id}
                        className="rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs dark:border-zinc-800/90 dark:bg-zinc-950 space-y-2.5"
                      >
                        {/* ROTA PRINCIPAL */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleToggleRota(grupo, [])}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-all cursor-pointer select-none",
                            isAllSelected
                              ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs"
                              : isSomeSelected
                              ? "border-zinc-400 bg-zinc-100/90 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                              : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-300 dark:hover:bg-zinc-900"
                          )}
                        >
                          <div className="flex items-center gap-3 truncate">
                            <div
                              className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                                isAllSelected
                                  ? "border-zinc-700 bg-zinc-800 text-zinc-100 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-900"
                                  : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                              )}
                            >
                              <GrupoIcone className="h-4 w-4" />
                            </div>

                            <div className="truncate">
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold uppercase tracking-wider">
                                  {grupo.label}
                                </p>
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                    isAllSelected
                                      ? "bg-zinc-800 text-zinc-200 dark:bg-zinc-200 dark:text-zinc-800"
                                      : isSomeSelected
                                      ? "border border-amber-500/30 bg-amber-500/20 text-amber-700 dark:text-amber-400"
                                      : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                                  )}
                                >
                                  {hasChildren
                                    ? `${selectedDescendantsCount}/${descendantIds.length} subrotas`
                                    : "Rota individual"}
                                </span>
                              </div>
                              <p
                                className={cn(
                                  "text-[11px]",
                                  isAllSelected
                                    ? "text-zinc-300 dark:text-zinc-600"
                                    : "text-zinc-500 dark:text-zinc-400"
                                )}
                              >
                                {isAllSelected
                                  ? "Módulo completo e todas as subrotas autorizadas"
                                  : isSomeSelected
                                  ? "Acesso parcial aos módulos desta rota"
                                  : "Clique para autorizar a rota e todas as subrotas"}
                              </p>
                            </div>
                          </div>

                          {/* Checkbox da Rota Principal */}
                          <div
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all",
                              isAllSelected
                                ? "border-zinc-50 bg-zinc-50 text-zinc-950 dark:border-zinc-950 dark:bg-zinc-950 dark:text-zinc-50"
                                : isSomeSelected
                                ? "border-amber-600 bg-amber-500 text-white"
                                : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950"
                            )}
                          >
                            {isAllSelected ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                            ) : isSomeSelected ? (
                              <Minus className="h-3.5 w-3.5 stroke-[3]" />
                            ) : null}
                          </div>
                        </div>

                        {/* DESENHO VERTICAL DAS SUBROTAS COM CONECTOR */}
                        {hasChildren && (
                          <div className="relative ml-5 border-l-2 border-zinc-200 pl-4 py-1 space-y-1.5 dark:border-zinc-800">
                            {children.map((sub) =>
                              renderSubrotaNode(sub, [grupo])
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* VINCULAÇÃO DE USUÁRIOS (SEPARADOS E FILTRADOS POR TIPO) */}
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                      <Label className="text-sm font-semibold">
                        Usuários Vinculados ({membros.length})
                      </Label>
                      <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {tipo === "interno" ? "Filtro: Internos" : "Filtro: Clientes"}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Exibindo apenas colaboradores compatíveis com o tipo &ldquo;{tipo}&rdquo;.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleSelectAllFilteredMembers}
                      className="h-7 text-xs px-2"
                    >
                      Marcar Filtrados
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearAllMembers}
                      className="h-7 text-xs px-2 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                    >
                      Limpar
                    </Button>
                  </div>
                </div>

                {/* Busca interna na lista de usuários */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <Input
                    type="search"
                    placeholder={`Buscar entre os usuários ${tipo === "interno" ? "internos" : "de clientes"}...`}
                    value={membrosSearch}
                    onChange={(e) => setMembrosSearch(e.target.value)}
                    className="pl-8 h-8 text-xs bg-white dark:bg-zinc-950"
                  />
                </div>

                {/* Lista de Usuários Disponíveis */}
                <div className="max-h-64 overflow-y-auto space-y-1.5 rounded-lg border border-zinc-200/80 bg-white p-2 dark:border-zinc-800/80 dark:bg-zinc-950">
                  {usuariosFiltradosSheet.length === 0 ? (
                    <div className="py-6 text-center text-xs text-zinc-400">
                      Nenhum usuário compatível com o filtro &ldquo;{tipo}&rdquo; encontrado.
                    </div>
                  ) : (
                    usuariosFiltradosSheet.map((user) => {
                      const isSelected = membros.includes(user.uid);
                      return (
                        <button
                          key={user.uid}
                          type="button"
                          onClick={() => handleToggleMembro(user.uid)}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-lg border p-2.5 text-left text-xs transition-colors cursor-pointer",
                            isSelected
                              ? "border-zinc-900 bg-zinc-100/90 font-medium text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                              : "border-transparent bg-zinc-50/50 text-zinc-700 hover:bg-zinc-100/70 dark:bg-zinc-900/30 dark:text-zinc-300 dark:hover:bg-zinc-900/70"
                          )}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            {/* Avatar */}
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 text-[11px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              {(user.nome || user.email || "U")
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>

                            <div className="truncate text-left">
                              <p className="font-semibold truncate">
                                {user.nome || user.email}
                              </p>
                              <div className="flex items-center gap-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                                <span>{user.cargo || user.role}</span>
                                {user.clienteNome && (
                                  <>
                                    <span>&bull;</span>
                                    <span
                                      className="inline-flex items-center gap-1 font-medium"
                                      style={{ color: user.clienteCor || undefined }}
                                    >
                                      {user.clienteNome}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            className={cn(
                              "h-4 w-4 shrink-0 rounded border flex items-center justify-center transition-colors",
                              isSelected
                                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                : "border-zinc-300 dark:border-zinc-700"
                            )}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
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
              form="grupo-sheet-form"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : sheetMode === "create" ? (
                <>
                  <Plus className="h-4 w-4" />
                  Cadastrar Grupo
                </>
              ) : (
                "Salvar Alterações"
              )}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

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
                      {userActivePermsCount} de {(auxiliares.catalogoPermissoes || []).length} ativas
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Defina individualmente o que este usuário tem autorização para realizar.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 self-start sm:self-auto shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToggleAllUserPerms}
                    className="h-7 text-xs"
                  >
                    {userActivePermsCount === (auxiliares.catalogoPermissoes || []).length && (auxiliares.catalogoPermissoes || []).length > 0
                      ? "Desmarcar Todas"
                      : "Habilitar Todas"}
                  </Button>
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
                </div>
              </div>

              {/* Busca de permissões no modal */}
              {(auxiliares.catalogoPermissoes || []).length > 4 && (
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

              {/* Lista de Permissões de Ação por Categoria */}
              {(auxiliares.catalogoPermissoes || []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800 space-y-2">
                  <Tag className="h-7 w-7 text-zinc-400 mx-auto" />
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    Nenhuma permissão cadastrada no catálogo
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                    Cadastre uma nova permissão ou gere as sugestões padrão no catálogo do sistema.
                  </p>
                  <div className="pt-2 flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSeedDefaultPerms}
                      disabled={seedingDefault}
                    >
                      <Sparkles className="h-3.5 w-3.5 mr-1 text-amber-500" />
                      Sugestões Padrão
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenCreatePerm()}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" />
                      Cadastrar Ação
                    </Button>
                  </div>
                </div>
              ) : permissoesUsuarioSheet.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400">
                  Nenhuma ação encontrada para &ldquo;{userPermSearch}&rdquo;.
                </div>
              ) : (
                <div className="space-y-4 pt-1">
                  {/* Agrupa as permissões por categoria */}
                  {Array.from(
                    new Set(permissoesUsuarioSheet.map((p) => p.categoria || "Geral"))
                  ).map((categoria) => {
                    const itens = permissoesUsuarioSheet.filter(
                      (p) => (p.categoria || "Geral") === categoria
                    );
                    const allCatActive = itens.every((p) =>
                      Boolean(userPermissoesMap[p.id])
                    );

                    return (
                      <div
                        key={categoria}
                        className="rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs dark:border-zinc-800/90 dark:bg-zinc-950 space-y-2.5"
                      >
                        {/* Cabeçalho da Categoria */}
                        <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800/70">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                              {categoria}
                            </span>
                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                              {itens.filter((p) => Boolean(userPermissoesMap[p.id])).length}/
                              {itens.length} ativas
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleCategoryUserPerms(itens)}
                            className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                          >
                            {allCatActive ? "Desmarcar todas" : "Marcar todas"}
                          </button>
                        </div>

                        {/* Itens da Categoria */}
                        <div className="space-y-1.5">
                          {itens.map((perm) => {
                            const isAtiva = Boolean(userPermissoesMap[perm.id]);
                            return (
                              <button
                                key={perm.id}
                                type="button"
                                onClick={() => handleToggleUserPerm(perm.id)}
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
                                      {isAtiva ? "Acesso liberado" : "Acesso bloqueado"}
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
                                  {isAtiva && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                                </div>
                              </button>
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
              disabled={savingUserPerms}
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

      {/* Sheet de Cadastro e Edição de Permissão no Catálogo */}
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
              disabled={submittingPerm}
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
    </div>
  );
}
