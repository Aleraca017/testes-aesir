"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Users,
  UserPlus,
  Shield,
  ShieldCheck,
  Mail,
  Briefcase,
  Building,
  Building2,
  GitBranch,
  Search,
  RefreshCw,
  Loader2,
  Pencil,
  Ban,
  CheckCircle2,
  KeyRound,
  IdCardLanyard,
  Bell,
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
import { CLIENT_PORTAL_LEAF_ROUTE_IDS } from "@/lib/client-access-routes";
import { useApiAuth } from "@/components/providers/api-auth-provider";

const INTERNAL_ROLE_OPTIONS = [
  {
    value: "adm",
    label: "Administrador",
    description: "Acesso total à gerência e configurações do sistema.",
  },
  {
    value: "operador",
    label: "Operador",
    description: "Acesso operacional aos módulos autorizados do sistema.",
  },
];

const MODE_CONFIG = {
  interno: {
    breadcrumbLeaf: "Usuários",
    title: "Usuários do Sistema",
    description:
      "Controle de acessos, cadastros de colaboradores internos e permissões corporativas.",
    searchPlaceholder: "Buscar por nome, e-mail, cargo ou UEN...",
    createButtonLabel: "Cadastrar Usuário",
    sheetCreateTitle: "Cadastrar Novo Usuário",
    emptyTitle: "Nenhum usuário interno encontrado",
    emptyDescription:
      'Clique em "Cadastrar Usuário" para adicionar um novo colaborador.',
    icon: Users,
  },
  cliente: {
    breadcrumbLeaf: "Clientes",
    title: "Usuários de Clientes",
    description:
      "Gerencie contas externas vinculadas a clientes corporativos e seus times de atendimento.",
    searchPlaceholder: "Buscar por nome, e-mail, cargo, cliente ou time...",
    createButtonLabel: "Cadastrar Usuário",
    sheetCreateTitle: "Cadastrar Usuário de Cliente",
    emptyTitle: "Nenhum usuário de cliente encontrado",
    emptyDescription:
      'Clique em "Cadastrar Usuário" para adicionar um usuário vinculado a um cliente.',
    icon: IdCardLanyard,
  },
};

export function UsuariosManagementView({ mode = "interno" }) {
  const isClienteMode = mode === "cliente";
  const config = MODE_CONFIG[isClienteMode ? "cliente" : "interno"];
  const HeaderIcon = config.icon;

  const { apiFetch } = useApiAuth();
  const anoAtual = new Date().getFullYear();
  const senhaPadrao = `Odeen@${anoAtual}`;

  const [usuarios, setUsuarios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [gruposCliente, setGruposCliente] = useState([]);
  const [uens, setUens] = useState([]);
  const [diretorias, setDiretorias] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(false);
  const [loadingGruposCliente, setLoadingGruposCliente] = useState(false);
  const [loadingUens, setLoadingUens] = useState(false);
  const [minhasPermissoes, setMinhasPermissoes] = useState({});
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionLoadingUid, setActionLoadingUid] = useState(null);

  const podeCriar = Boolean(minhasPermissoes?.criar_usuario);
  const podeEditar = Boolean(minhasPermissoes?.editar_usuario);
  const podeBloquear = Boolean(minhasPermissoes?.bloquear_usuarios);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState("create"); // "create" | "edit"
  const [selectedUser, setSelectedUser] = useState(null);

  // Campos do formulário
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [cargo, setCargo] = useState("");
  const [role, setRole] = useState(isClienteMode ? "cliente" : "operador");
  const [clienteId, setClienteId] = useState("");
  const [timeCliente, setTimeCliente] = useState("");
  const [grupoAcessoId, setGrupoAcessoId] = useState("");
  const [uenId, setUenId] = useState("");
  const [notifOctadesk, setNotifOctadesk] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resettingInSheet, setResettingInSheet] = useState(false);

  const carregarUsuarios = useCallback(async () => {
    try {
      const response = await apiFetch(
        `/api/gerencia/usuarios?tipo=${encodeURIComponent(mode)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );
      const data = await response.json();

      if (!response.ok) {
        toast.error("Erro ao carregar usuários", {
          description: data.error || "Não foi possível consultar os usuários.",
        });
        setLoadingList(false);
        return;
      }

      setUsuarios(data.usuarios || []);
      if (data.minhasPermissoes && typeof data.minhasPermissoes === "object") {
        setMinhasPermissoes(data.minhasPermissoes);
      }
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível buscar a lista de usuários.",
      });
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch, mode]);

  const handleRefresh = () => {
    setLoadingList(true);
    carregarUsuarios();
  };

  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      try {
        const response = await apiFetch(
          `/api/gerencia/usuarios?tipo=${encodeURIComponent(mode)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();

        if (isMounted) {
          if (!response.ok) {
            toast.error("Erro ao carregar usuários", {
              description:
                data.error || "Não foi possível consultar os usuários.",
            });
            setLoadingList(false);
            return;
          }

          setUsuarios(data.usuarios || []);
          if (
            data.minhasPermissoes &&
            typeof data.minhasPermissoes === "object"
          ) {
            setMinhasPermissoes(data.minhasPermissoes);
          }
          setLoadingList(false);
        }
      } catch {
        if (isMounted) {
          toast.error("Falha de conexão", {
            description: "Não foi possível buscar a lista de usuários.",
          });
          setLoadingList(false);
        }
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [apiFetch, mode]);

  // Busca clientes em tempo real apenas quando o select de Cliente é aberto na rota de Clientes
  const handleFetchClientesOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || !isClienteMode) return;
      setLoadingClientes(true);
      try {
        const response = await apiFetch(
          "/api/gerencia/usuarios?scope=clientes",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setClientes(data.clientes || []);
        }
      } catch {
        toast.error("Erro ao carregar clientes", {
          description:
            "Não foi possível buscar a lista atualizada de clientes.",
        });
      } finally {
        setLoadingClientes(false);
      }
    },
    [apiFetch, isClienteMode]
  );

  // Busca grupos de acesso do tipo Cliente sob demanda ao abrir o seletor
  const handleFetchGruposClienteOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || !isClienteMode) return;
      setLoadingGruposCliente(true);
      try {
        const response = await apiFetch(
          "/api/gerencia/usuarios?scope=grupos_cliente",
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json();
        if (response.ok) {
          setGruposCliente(data.gruposCliente || []);
        }
      } catch {
        toast.error("Erro ao carregar grupos de acesso", {
          description:
            "Não foi possível buscar os grupos de acesso disponíveis para clientes.",
        });
      } finally {
        setLoadingGruposCliente(false);
      }
    },
    [apiFetch, isClienteMode]
  );

  // Busca UENs e Diretorias em tempo real apenas quando o select de UEN é aberto na rota Interna
  const handleFetchUensOnOpen = useCallback(
    async (isOpen) => {
      if (!isOpen || isClienteMode) return;
      setLoadingUens(true);
      try {
        const response = await apiFetch("/api/gerencia/usuarios?scope=uens", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json();
        if (response.ok) {
          setUens(data.uens || []);
          setDiretorias(data.diretorias || []);
        }
      } catch {
        toast.error("Erro ao carregar UENs", {
          description: "Não foi possível buscar a lista atualizada de UENs.",
        });
      } finally {
        setLoadingUens(false);
      }
    },
    [apiFetch, isClienteMode]
  );

  const handleOpenCreateSheet = () => {
    if (!podeCriar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'criar_usuario' habilitada.",
      });
      return;
    }
    setSheetMode("create");
    setSelectedUser(null);
    setNome("");
    setEmail("");
    setCargo("");
    setRole(isClienteMode ? "cliente" : "operador");
    setClienteId("");
    setTimeCliente("");
    setGrupoAcessoId("");
    setUenId("");
    setNotifOctadesk(false);
    setSheetOpen(true);
  };

  const handleOpenEditSheet = (user) => {
    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_usuario' habilitada.",
      });
      return;
    }
    setSheetMode("edit");
    setSelectedUser(user);
    setNome(user.nome || "");
    setEmail(user.email || "");
    setCargo(user.cargo || "");
    setRole(
      isClienteMode ? "cliente" : user.role === "adm" ? "adm" : "operador"
    );
    setClienteId(user.clienteId || "");
    setTimeCliente(user.timeCliente || "");
    setGrupoAcessoId(user.grupoAcessoId || "");
    setUenId(user.uenId || "");
    setNotifOctadesk(Boolean(user.notificacoes?.octadesk));
    setSheetOpen(true);
  };

  const handleSubmitSheet = async (e) => {
    e.preventDefault();

    if (sheetMode === "create" && !podeCriar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'criar_usuario' habilitada.",
      });
      return;
    }

    if (sheetMode === "edit" && !podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_usuario' habilitada.",
      });
      return;
    }

    if (isClienteMode && !clienteId) {
      toast.error("Cliente obrigatório", {
        description:
          "Selecione o cliente vinculado antes de salvar este usuário.",
      });
      return;
    }

    setSubmitting(true);

    const uenObj = !isClienteMode
      ? uens.find((u) => u.id === (uenId || null))
      : null;
    const dirObj = uenObj?.diretoriaId
      ? diretorias.find((d) => d.id === uenObj.diretoriaId)
      : null;

    const clienteObj = isClienteMode
      ? clientes.find((c) => c.id === (clienteId || null))
      : null;
    const grupoClienteObj = isClienteMode
      ? gruposCliente.find((g) => g.id === (grupoAcessoId || null))
      : null;

    const fallbackClienteNome =
      sheetMode === "edit" && selectedUser?.clienteId === clienteId
        ? selectedUser?.clienteNome
        : null;
    const fallbackClienteCor =
      sheetMode === "edit" && selectedUser?.clienteId === clienteId
        ? selectedUser?.clienteCor
        : null;
    const fallbackGrupoNome =
      sheetMode === "edit" && selectedUser?.grupoAcessoId === grupoAcessoId
        ? selectedUser?.grupoAcessoNome
        : null;
    const fallbackGrupoPerms =
      sheetMode === "edit" && selectedUser?.grupoAcessoId === grupoAcessoId
        ? selectedUser?.grupoPermissoes || []
        : [];
    const fallbackUenNome =
      sheetMode === "edit" && selectedUser?.uenId === uenId
        ? selectedUser?.uenNome
        : null;
    const fallbackDiretoriaId =
      sheetMode === "edit" && selectedUser?.uenId === uenId
        ? selectedUser?.diretoriaId
        : null;
    const fallbackDiretoriaNome =
      sheetMode === "edit" && selectedUser?.uenId === uenId
        ? selectedUser?.diretoriaNome
        : null;

    const resolvedTimeCliente = isClienteMode
      ? timeCliente?.trim() || null
      : null;

    const requestBody = isClienteMode
      ? {
          tipo: "cliente",
          nome,
          email,
          cargo: cargo.trim(),
          clienteId,
          timeCliente: resolvedTimeCliente,
          grupoAcessoId: grupoAcessoId || null,
        }
      : {
          tipo: "interno",
          nome,
          email,
          cargo,
          role,
          uenId: uenId || null,
          notificacoes: {
            octadesk: Boolean(notifOctadesk),
          },
        };

    try {
      if (sheetMode === "create") {
        const response = await apiFetch("/api/gerencia/usuarios", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            data.title ||
              (response.status === 403
                ? "Ação bloqueada pelo servidor"
                : "Erro ao criar usuário"),
            {
              description: data.error || "Verifique as permissões de acesso.",
            }
          );
          setSubmitting(false);
          return;
        }

        toast.success("Usuário cadastrado com sucesso", {
          description: `${data.usuario.nome} cadastrado com sucesso.`,
        });

        const novoUsuario = {
          ...data.usuario,
          ...(isClienteMode
            ? {
                clienteId,
                clienteNome:
                  data.usuario.clienteNome ?? (clienteObj ? clienteObj.nome : null),
                clienteCor:
                  data.usuario.clienteCor ??
                  (clienteObj ? clienteObj.corSistema : null),
                timeCliente: data.usuario.timeCliente ?? resolvedTimeCliente,
                grupoAcessoId:
                  data.usuario.grupoAcessoId ?? (grupoAcessoId || null),
                grupoAcessoNome:
                  data.usuario.grupoAcessoNome ??
                  (grupoClienteObj ? grupoClienteObj.nome : null),
                grupoPermissoes:
                  data.usuario.grupoPermissoes ??
                  (grupoClienteObj ? grupoClienteObj.permissoes || [] : []),
              }
            : {
                uenId: data.usuario.uenId ?? (uenObj ? uenObj.id : null),
                uenNome: data.usuario.uenNome ?? (uenObj ? uenObj.nome : null),
                diretoriaId:
                  data.usuario.diretoriaId ??
                  (uenObj ? uenObj.diretoriaId : null),
                diretoriaNome:
                  data.usuario.diretoriaNome ??
                  (dirObj ? dirObj.nome : uenObj?.diretoriaNome || null),
                notificacoes: data.usuario.notificacoes ?? {
                  octadesk: Boolean(notifOctadesk),
                },
              }),
        };

        setUsuarios((prev) => [novoUsuario, ...prev]);
        setSheetOpen(false);
      } else if (sheetMode === "edit" && selectedUser) {
        const response = await apiFetch("/api/gerencia/usuarios", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uid: selectedUser.uid,
            ...requestBody,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          toast.error(
            data.title ||
              (response.status === 403
                ? "Ação bloqueada pelo servidor"
                : "Erro ao editar usuário"),
            {
              description:
                data.error || "Não foi possível salvar as alterações.",
            }
          );
          setSubmitting(false);
          return;
        }

        toast.success("Usuário atualizado", {
          description: `Dados de ${nome} atualizados com sucesso.`,
        });

        setUsuarios((prev) =>
          prev.map((u) =>
            u.uid === selectedUser.uid
              ? {
                  ...u,
                  nome: nome.trim(),
                  email: email.trim().toLowerCase(),
                  cargo: cargo.trim(),
                  role: isClienteMode ? "cliente" : role,
                  ...(isClienteMode
                    ? {
                        clienteId,
                        clienteNome: clienteObj?.nome || fallbackClienteNome,
                        clienteCor:
                          clienteObj?.corSistema || fallbackClienteCor,
                        timeCliente: resolvedTimeCliente,
                        grupoAcessoId: grupoAcessoId || null,
                        grupoAcessoNome: grupoAcessoId
                          ? grupoClienteObj?.nome || fallbackGrupoNome
                          : null,
                        grupoPermissoes: grupoAcessoId
                          ? grupoClienteObj?.permissoes || fallbackGrupoPerms
                          : [],
                      }
                    : {
                        uenId: uenId || null,
                        uenNome: uenId ? uenObj?.nome || fallbackUenNome : null,
                        diretoriaId: uenId
                          ? uenObj?.diretoriaId || fallbackDiretoriaId
                          : null,
                        diretoriaNome: uenId
                          ? dirObj?.nome ||
                            uenObj?.diretoriaNome ||
                            fallbackDiretoriaNome
                          : null,
                        notificacoes: {
                          ...(u.notificacoes && typeof u.notificacoes === "object"
                            ? u.notificacoes
                            : {}),
                          octadesk: Boolean(notifOctadesk),
                        },
                      }),
                }
              : u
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

  const handleToggleBlock = async (user) => {
    if (!podeBloquear) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'bloquear_usuarios' habilitada.",
      });
      return;
    }

    const nextDisabled = !user.disabled;
    setActionLoadingUid(user.uid);

    try {
      const response = await apiFetch("/api/gerencia/usuarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: user.uid,
          tipo: mode,
          disabled: nextDisabled,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Falha na operação",
          {
            description:
              data.error ||
              "Não foi possível alterar o bloqueio deste usuário.",
          }
        );
        setActionLoadingUid(null);
        return;
      }

      setUsuarios((prev) =>
        prev.map((u) =>
          u.uid === user.uid ? { ...u, disabled: nextDisabled } : u
        )
      );

      if (nextDisabled) {
        toast.warning("Acesso bloqueado", {
          description: `O acesso de ${user.nome || user.email} foi suspenso.`,
        });
      } else {
        toast.success("Acesso liberado", {
          description: `O acesso de ${user.nome || user.email} foi reativado.`,
        });
      }
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível alterar o status de bloqueio.",
      });
    } finally {
      setActionLoadingUid(null);
    }
  };

  const handleResetPassword = async (user) => {
    if (!podeEditar) {
      toast.error("Ação bloqueada", {
        description:
          "Você não possui a permissão 'editar_usuario' habilitada.",
      });
      return;
    }

    setResettingInSheet(true);
    try {
      const response = await apiFetch("/api/gerencia/usuarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: user.uid,
          tipo: mode,
          resetPassword: true,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        toast.error(
          response.status === 403
            ? "Ação bloqueada pelo servidor"
            : "Erro ao resetar senha",
          {
            description: data.error || "Não foi possível redefinir a senha.",
          }
        );
        setResettingInSheet(false);
        return;
      }

      toast.success("Senha redefinida com sucesso", {
        description: `A senha de ${user.nome || user.email} foi redefinida para a senha padrão.`,
      });
    } catch {
      toast.error("Erro de conexão", {
        description: "Não foi possível resetar a senha no momento.",
      });
    } finally {
      setResettingInSheet(false);
    }
  };

  const opcoesClientes = useMemo(() => {
    if (!isClienteMode) return [];
    const base = clientes.map((c) => ({
      value: c.id,
      label: c.nome,
      color: c.corSistema,
    }));
    if (
      sheetMode === "edit" &&
      selectedUser?.clienteId &&
      !base.some((opt) => opt.value === selectedUser.clienteId)
    ) {
      base.unshift({
        value: selectedUser.clienteId,
        label: selectedUser.clienteNome || "Cliente vinculado",
        color: selectedUser.clienteCor || "#3b82f6",
      });
    }
    return base;
  }, [isClienteMode, clientes, sheetMode, selectedUser]);

  const opcoesGruposCliente = useMemo(() => {
    if (!isClienteMode) return [];
    const describeGrupo = (perms = []) => {
      const labels = [];
      if (perms.includes("tickets-cliente-nova")) labels.push("Abrir Tickets");
      if (perms.includes("tickets-cliente-historico"))
        labels.push("Acompanhar Tickets (SSE)");
      if (perms.includes("webmonitoramento-configuracao"))
        labels.push("Webmon Configurar");
      if (perms.includes("webmonitoramento-dashboards"))
        labels.push("Webmon Dashboards");
      if (perms.includes("webmonitoramento-feed"))
        labels.push("Webmon Feed (SSE)");
      if (perms.includes("inteligencia-sindicancia-nova"))
        labels.push("Nova Sindicância");
      return labels.length > 0
        ? labels.join(" • ")
        : "Sem rotas de portal habilitadas";
    };

    const base = gruposCliente.map((g) => ({
      value: g.id,
      label: g.nome,
      description: describeGrupo(g.permissoes || []),
    }));

    if (
      sheetMode === "edit" &&
      selectedUser?.grupoAcessoId &&
      !base.some((opt) => opt.value === selectedUser.grupoAcessoId)
    ) {
      base.unshift({
        value: selectedUser.grupoAcessoId,
        label: selectedUser.grupoAcessoNome || "Grupo vinculado",
        description: describeGrupo(selectedUser.grupoPermissoes || []),
      });
    }
    return base;
  }, [isClienteMode, gruposCliente, sheetMode, selectedUser]);

  const opcoesUens = useMemo(() => {
    if (isClienteMode) return [];
    const base = uens.map((u) => {
      const dir = diretorias.find((d) => d.id === u.diretoriaId);
      const dirNome = dir?.nome || u.diretoriaNome;
      return {
        value: u.id,
        label: u.nome,
        description: dirNome ? `Diretoria: ${dirNome}` : undefined,
      };
    });
    if (
      sheetMode === "edit" &&
      selectedUser?.uenId &&
      !base.some((opt) => opt.value === selectedUser.uenId)
    ) {
      base.unshift({
        value: selectedUser.uenId,
        label: selectedUser.uenNome || "UEN vinculada",
        description: selectedUser.diretoriaNome
          ? `Diretoria: ${selectedUser.diretoriaNome}`
          : undefined,
      });
    }
    return base;
  }, [isClienteMode, uens, diretorias, sheetMode, selectedUser]);

  const uenSelecionadaInfo = useMemo(() => {
    if (isClienteMode || !uenId) return null;
    const u = uens.find((item) => item.id === uenId);
    if (u) {
      const dir = diretorias.find((d) => d.id === u.diretoriaId);
      return {
        ...u,
        diretoriaNome: dir?.nome || u.diretoriaNome || null,
      };
    }
    if (sheetMode === "edit" && selectedUser?.uenId === uenId) {
      return {
        id: selectedUser.uenId,
        nome: selectedUser.uenNome,
        diretoriaId: selectedUser.diretoriaId,
        diretoriaNome: selectedUser.diretoriaNome || null,
      };
    }
    return null;
  }, [isClienteMode, uenId, uens, diretorias, sheetMode, selectedUser]);

  const clienteSelecionadoInfo = useMemo(() => {
    if (!isClienteMode || !clienteId) return null;
    const found = clientes.find((c) => c.id === clienteId);
    if (found) return found;
    if (sheetMode === "edit" && selectedUser?.clienteId === clienteId) {
      return {
        id: selectedUser.clienteId,
        nome: selectedUser.clienteNome || "Cliente vinculado",
        corSistema: selectedUser.clienteCor || "#3b82f6",
        times: selectedUser.timeCliente ? [selectedUser.timeCliente] : [],
      };
    }
    return null;
  }, [isClienteMode, clienteId, clientes, sheetMode, selectedUser]);

  const opcoesTimesCliente = useMemo(() => {
    if (!isClienteMode) return [];
    const lista = Array.isArray(clienteSelecionadoInfo?.times)
      ? [...clienteSelecionadoInfo.times]
      : [];
    if (timeCliente && !lista.includes(timeCliente)) {
      lista.unshift(timeCliente);
    }
    return lista.map((t) => ({
      value: t,
      label: t,
    }));
  }, [isClienteMode, clienteSelecionadoInfo, timeCliente]);

  const usuariosFiltrados = useMemo(() => {
    const termo = searchQuery.toLowerCase().trim();
    if (!termo) return usuarios;
    return usuarios.filter((u) => {
      const commonMatch =
        u.nome?.toLowerCase().includes(termo) ||
        u.email?.toLowerCase().includes(termo) ||
        u.cargo?.toLowerCase().includes(termo);

      if (commonMatch) return true;

      if (isClienteMode) {
        return (
          u.clienteNome?.toLowerCase().includes(termo) ||
          u.timeCliente?.toLowerCase().includes(termo) ||
          u.grupoAcessoNome?.toLowerCase().includes(termo)
        );
      }

      return (
        u.uenNome?.toLowerCase().includes(termo) ||
        u.diretoriaNome?.toLowerCase().includes(termo)
      );
    });
  }, [usuarios, searchQuery, isClienteMode]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Usuários</span>
            {isClienteMode && (
              <>
                <span>&bull;</span>
                <span>{config.breadcrumbLeaf}</span>
              </>
            )}
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <HeaderIcon className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            {config.title}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {config.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isClienteMode && (
            <Link
              href="/gerencia/usuarios/grupos-acesso"
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-900 shadow-sm transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            >
              <ShieldCheck className="h-4 w-4" />
              Grupos de Acesso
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

          

          <Button
            type="button"
            onClick={handleOpenCreateSheet}
            disabled={!podeCriar}
            title={
              !podeCriar
                ? "Sem permissão para cadastrar usuários (criar_usuario = true)"
                : config.createButtonLabel
            }
            className={cn(
              !podeCriar &&
                "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
            )}
          >
            <UserPlus className="h-4 w-4" />
            {config.createButtonLabel}
          </Button>
        </div>
      </motion.div>

      {/* Tabela Principal */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
      >
        <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <Input
                  type="search"
                  placeholder={config.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Total: <strong>{usuariosFiltrados.length}</strong> usuário(s)
              </span>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {loadingList ? (
              <div className="flex flex-col items-center justify-center py-16 text-zinc-500 dark:text-zinc-400 gap-3">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Carregando lista de usuários...</span>
              </div>
            ) : usuariosFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 py-14 text-center dark:border-zinc-800">
                <HeaderIcon className="h-8 w-8 text-zinc-400 mb-2" />
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  {config.emptyTitle}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {config.emptyDescription}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden">
                <Table>
                  <TableHeader className="bg-zinc-100/80 dark:bg-zinc-900/80">
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>E-mail</TableHead>
                      <TableHead>Cargo</TableHead>
                      {isClienteMode ? (
                        <>
                          <TableHead>Cliente / Time</TableHead>
                          <TableHead>Acesso ao Portal</TableHead>
                        </>
                      ) : (
                        <>
                          <TableHead>UEN / Diretoria</TableHead>
                          <TableHead>Perfil</TableHead>
                        </>
                      )}
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usuariosFiltrados.map((u) => {
                      const isProcessing = actionLoadingUid === u.uid;
                      return (
                        <TableRow
                          key={u.uid}
                          className={cn(
                            u.disabled &&
                              "opacity-60 bg-zinc-50/50 dark:bg-zinc-900/30"
                          )}
                        >
                          {/* Nome */}
                          <TableCell className="font-medium text-zinc-900 dark:text-zinc-100">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                                {(u.nome || u.email || "U")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <div className="flex items-center gap-2">
                                <span>{u.nome || "—"}</span>
                                {u.disabled && (
                                  <span className="rounded-full bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-600 dark:text-red-400">
                                    Bloqueado
                                  </span>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          {/* E-mail */}
                          <TableCell className="text-zinc-600 dark:text-zinc-400">
                            {u.email}
                          </TableCell>

                          {/* Cargo */}
                          <TableCell className="text-zinc-700 dark:text-zinc-300">
                            {u.cargo || "—"}
                          </TableCell>

                          {isClienteMode ? (
                            <>
                              <TableCell className="text-zinc-700 dark:text-zinc-300">
                                {u.clienteId ? (
                                  <div className="flex flex-col items-start gap-1">
                                    <div className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                                      <span
                                        className="h-2 w-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor:
                                            u.clienteCor || "#3b82f6",
                                        }}
                                      />
                                      <span>
                                        {u.clienteNome || "Cliente vinculado"}
                                      </span>
                                    </div>
                                    {u.timeCliente && (
                                      <span className="inline-flex items-center gap-1 rounded border border-zinc-200/80 bg-zinc-100/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/80 dark:text-zinc-300">
                                        <Users className="h-2.5 w-2.5" />
                                        Time: {u.timeCliente}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500">
                                    —
                                  </span>
                                )}
                              </TableCell>

                              {/* Grupo de Acesso e Rotas do Portal */}
                              <TableCell className="text-xs">
                                {u.grupoAcessoId ? (
                                  <div className="flex flex-col items-start gap-1">
                                    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                      <ShieldCheck className="h-3 w-3 shrink-0" />
                                      <span>
                                        {u.grupoAcessoNome || "Grupo vinculado"}
                                      </span>
                                    </span>
                                    <div className="flex flex-wrap gap-1">
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "tickets-cliente-nova"
                                        ) && (
                                          <span className="rounded border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300">
                                            Abrir Tickets
                                          </span>
                                        )}
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "tickets-cliente-historico"
                                        ) && (
                                          <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                                            Acompanhar (SSE)
                                          </span>
                                        )}
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "webmonitoramento-configuracao"
                                        ) && (
                                          <span className="rounded border border-zinc-400/30 bg-zinc-500/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:text-zinc-300">
                                            Webmon Configurar
                                          </span>
                                        )}
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "webmonitoramento-dashboards"
                                        ) && (
                                          <span className="rounded border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
                                            Webmon Dashboards
                                          </span>
                                        )}
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "webmonitoramento-feed"
                                        ) && (
                                          <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:text-sky-300">
                                            Webmon Feed (SSE)
                                          </span>
                                        )}
                                      {Array.isArray(u.grupoPermissoes) &&
                                        u.grupoPermissoes.includes(
                                          "inteligencia-sindicancia-nova"
                                        ) && (
                                          <span className="rounded border border-red-500/25 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:text-red-300">
                                            Nova Sindicância
                                          </span>
                                        )}
                                      {(!Array.isArray(u.grupoPermissoes) ||
                                        !CLIENT_PORTAL_LEAF_ROUTE_IDS.some((r) =>
                                          u.grupoPermissoes.includes(r)
                                        )) && (
                                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                          Sem rotas de portal
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                    Sem grupo &bull; Bloqueado no Portal
                                  </span>
                                )}
                              </TableCell>
                            </>
                          ) : (
                            <>
                              {/* UEN / Diretoria */}
                              <TableCell className="text-zinc-700 dark:text-zinc-300">
                                {u.uenId || u.uenNome ? (
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                      <GitBranch className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                                      <span>{u.uenNome || "UEN definida"}</span>
                                    </div>
                                    {u.diretoriaNome && (
                                      <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                        <Building2 className="h-3 w-3 text-zinc-400 shrink-0" />
                                        <span>{u.diretoriaNome}</span>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-zinc-400 dark:text-zinc-500">
                                    —
                                  </span>
                                )}
                              </TableCell>

                              {/* Perfil */}
                              <TableCell>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {u.role === "adm" ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-900/20 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold uppercase text-zinc-50 dark:border-zinc-100/20 dark:bg-zinc-100 dark:text-zinc-950">
                                      <Shield className="h-2.5 w-2.5" />
                                      Administrador
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                      Operador
                                    </span>
                                  )}
                                  {u.notificacoes?.octadesk && (
                                    <span
                                      title="Recebe notificações de novas mensagens do Octadesk no Windows"
                                      className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300"
                                    >
                                      <Bell className="h-2.5 w-2.5" />
                                      Octadesk
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                            </>
                          )}

                          {/* Ações */}
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!podeEditar}
                                onClick={() => handleOpenEditSheet(u)}
                                title={
                                  !podeEditar
                                    ? "Sem permissão para editar usuários (editar_usuario = true)"
                                    : "Editar usuário"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeEditar &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </Button>

                              <Button
                                type="button"
                                variant={
                                  u.disabled ? "secondary" : "destructive"
                                }
                                size="sm"
                                disabled={isProcessing || !podeBloquear}
                                onClick={() => handleToggleBlock(u)}
                                title={
                                  !podeBloquear
                                    ? "Sem permissão para alterar bloqueio (bloquear_usuarios = true)"
                                    : u.disabled
                                    ? "Desbloquear acesso do usuário"
                                    : "Bloquear acesso do usuário"
                                }
                                className={cn(
                                  "h-8 px-3 text-xs",
                                  !podeBloquear &&
                                    "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                                )}
                              >
                                {isProcessing ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : u.disabled ? (
                                  <>
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Desbloquear
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3.5 w-3.5" />
                                    Bloquear
                                  </>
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

      {/* Sheet de Metade da Tela para Criação e Edição */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent onClose={() => setSheetOpen(false)}>
          <div className="space-y-6">
            <SheetHeader>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                <HeaderIcon className="h-3.5 w-3.5" />
                {sheetMode === "create"
                  ? isClienteMode
                    ? "Novo Usuário Cliente"
                    : "Novo Cadastro"
                  : "Configuração de Usuário"}
              </div>
              <SheetTitle>
                {sheetMode === "create"
                  ? config.sheetCreateTitle
                  : `Editar Usuário: ${selectedUser?.nome || selectedUser?.email}`}
              </SheetTitle>
              <SheetDescription>
                {sheetMode === "create"
                  ? `Preencha os dados abaixo. A senha inicial será configurada como ${senhaPadrao}.`
                  : "Altere os dados cadastrais ou redefina a senha de acesso para o padrão institucional."}
              </SheetDescription>
            </SheetHeader>

            <form
              id="usuario-sheet-form"
              onSubmit={handleSubmitSheet}
              className="space-y-5 pt-2"
            >
              {/* Nome */}
              <div className="space-y-2">
                <Label htmlFor="sheet-nome">Nome completo</Label>
                <div className="relative">
                  <Users className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    id="sheet-nome"
                    name="nome"
                    type="text"
                    placeholder="Ex.: Alexandre Jesus"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* E-mail */}
              <div className="space-y-2">
                <Label htmlFor="sheet-email">
                  {isClienteMode ? "E-mail de acesso" : "E-mail corporativo"}
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    id="sheet-email"
                    name="email"
                    type="email"
                    placeholder={
                      isClienteMode ? "nome@empresa.com" : "usuario@odeen.com"
                    }
                    spellCheck="false"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {/* Cargo (obrigatório em internos, opcional em clientes) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="sheet-cargo">Cargo</Label>
                  {isClienteMode && (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Opcional
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Briefcase className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <Input
                    id="sheet-cargo"
                    name="cargo"
                    type="text"
                    placeholder={
                      isClienteMode
                        ? "Ex.: Gerente de Segurança, Analista..."
                        : "Ex.: Analista de Investigação, Coordenador..."
                    }
                    required={!isClienteMode}
                    value={cargo}
                    onChange={(e) => setCargo(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {isClienteMode ? (
                <>
                  {/* Cliente Vinculado (obrigatório) e Time do Cliente */}
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label
                          htmlFor="sheet-cliente"
                          className="flex items-center gap-2"
                        >
                          <Building className="h-4 w-4 text-zinc-500" />
                          Cliente Vinculado
                          {loadingClientes && (
                            <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                          )}
                        </Label>
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          Obrigatório
                        </span>
                      </div>

                      <SearchableSelect
                        id="sheet-cliente"
                        value={clienteId}
                        onOpenChange={handleFetchClientesOnOpen}
                        loading={loadingClientes}
                        onValueChange={(val) => {
                          const nextClienteId = val || "";
                          setClienteId(nextClienteId);
                          const nextCliente = clientes.find(
                            (c) => c.id === nextClienteId
                          );
                          const nextTimes = Array.isArray(nextCliente?.times)
                            ? nextCliente.times
                            : [];
                          if (nextTimes.length === 1) {
                            setTimeCliente(nextTimes[0]);
                          } else {
                            setTimeCliente("");
                          }
                        }}
                        options={opcoesClientes}
                        placeholder="Selecione o cliente vinculado..."
                        searchPlaceholder="Buscar cliente por nome..."
                        emptyMessage="Nenhum cliente encontrado com este nome."
                        icon={Building}
                      />

                      {clienteSelecionadoInfo && (
                        <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                          <span
                            className="h-2.5 w-2.5 rounded-full inline-block shrink-0 ring-1 ring-white dark:ring-zinc-900"
                            style={{
                              backgroundColor:
                                clienteSelecionadoInfo.corSistema || "#3b82f6",
                            }}
                          />
                          <span>
                            Cliente selecionado:{" "}
                            <strong>{clienteSelecionadoInfo.nome}</strong>
                          </span>
                        </div>
                      )}
                    </div>

                    {Boolean(clienteId) && (
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-2">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor="sheet-time-cliente"
                            className="flex items-center gap-2 text-xs font-semibold"
                          >
                            <Users className="h-4 w-4 text-zinc-500" />
                            Time do Usuário no Cliente
                            {loadingClientes && (
                              <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                            )}
                          </Label>
                          {opcoesTimesCliente.length > 0 && (
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {opcoesTimesCliente.length} time(s) disponível(is)
                            </span>
                          )}
                        </div>

                        <SearchableSelect
                          id="sheet-time-cliente"
                          value={timeCliente}
                          onOpenChange={handleFetchClientesOnOpen}
                          loading={loadingClientes}
                          onValueChange={(val) => setTimeCliente(val || "")}
                          options={opcoesTimesCliente}
                          placeholder="Selecione um time..."
                          searchPlaceholder="Buscar time do cliente..."
                          emptyMessage="Este cliente não possui times cadastrados."
                          clearOptionLabel="Sem time vinculado"
                          clearOptionValue=""
                          allowClear
                          icon={Users}
                        />

                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Define a qual time de{" "}
                          <strong>
                            {clienteSelecionadoInfo?.nome || "cliente"}
                          </strong>{" "}
                          este usuário é vinculado para abertura e visibilidade
                          de solicitações.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Grupo de Acesso do Portal do Cliente */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="sheet-grupo-acesso-cliente"
                        className="flex items-center gap-2 text-xs font-semibold"
                      >
                        <ShieldCheck className="h-4 w-4 text-zinc-500" />
                        Grupo de Acesso (Portal do Cliente)
                        {loadingGruposCliente && (
                          <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                        )}
                      </Label>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Controla acesso ao portal
                      </span>
                    </div>

                    <SearchableSelect
                      id="sheet-grupo-acesso-cliente"
                      value={grupoAcessoId}
                      onOpenChange={handleFetchGruposClienteOnOpen}
                      loading={loadingGruposCliente}
                      onValueChange={(val) => setGrupoAcessoId(val || "")}
                      options={opcoesGruposCliente}
                      placeholder="Selecione um grupo de acesso de cliente..."
                      searchPlaceholder="Buscar grupo de acesso..."
                      emptyMessage="Nenhum grupo do tipo Cliente cadastrado em Grupos de Acesso."
                      clearOptionLabel="Sem grupo (acesso ao portal bloqueado)"
                      clearOptionValue=""
                      allowClear
                      icon={ShieldCheck}
                    />

                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Somente usuários vinculados a um grupo do tipo{" "}
                      <strong>Cliente</strong> com rotas habilitadas conseguem
                      acessar o Portal do Cliente (<code>clientes-aesir</code>).
                    </p>
                  </div>

                  {/* Perfil fixo de Cliente */}
                  <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                    <div className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
                      <Shield className="h-4 w-4 text-zinc-500" />
                      <span>Nível de acesso atribuído automaticamente</span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">
                      Cliente
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {/* UEN e Diretoria (Exclusivo para Usuários Internos) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label
                        htmlFor="sheet-uen"
                        className="flex items-center gap-2"
                      >
                        <GitBranch className="h-4 w-4 text-zinc-500" />
                        UEN (Unidade)
                        {loadingUens && (
                          <Loader2 className="h-3 w-3 animate-spin text-zinc-400" />
                        )}
                      </Label>
                      <SearchableSelect
                        id="sheet-uen"
                        value={uenId}
                        onValueChange={(val) => setUenId(val || "")}
                        onOpenChange={handleFetchUensOnOpen}
                        loading={loadingUens}
                        options={opcoesUens}
                        placeholder="Selecione uma UEN..."
                        searchPlaceholder="Buscar UEN por nome..."
                        emptyMessage="Nenhuma UEN encontrada."
                        clearOptionLabel="Nenhuma UEN vinculada"
                        clearOptionValue=""
                        allowClear
                        icon={GitBranch}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-zinc-500" />
                        Diretoria Vinculada
                      </Label>
                      <div className="flex h-10 w-full items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                        <Building2 className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                        {uenSelecionadaInfo?.diretoriaNome ? (
                          <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                            {uenSelecionadaInfo.diretoriaNome}
                          </span>
                        ) : (
                          <span className="truncate italic text-zinc-400 dark:text-zinc-500">
                            {uenId
                              ? "Sem diretoria vinculada"
                              : "Preenchida conforme a UEN"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Nível de Permissão (apenas Administrador e Operador) */}
                  <div className="space-y-2.5">
                    <Label>Nível de Permissão</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {INTERNAL_ROLE_OPTIONS.map((opt) => {
                        const active = role === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setRole(opt.value)}
                            className={cn(
                              "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                              active
                                ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950 shadow-sm"
                                : "border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:bg-zinc-900"
                            )}
                          >
                            <div className="flex w-full items-center justify-between mb-1">
                              <span className="text-xs font-bold uppercase tracking-wider">
                                {opt.label}
                              </span>
                              <Shield className="h-4 w-4 opacity-80" />
                            </div>
                            <span
                              className={cn(
                                "text-[11px] leading-snug",
                                active
                                  ? "text-zinc-300 dark:text-zinc-700"
                                  : "text-zinc-500 dark:text-zinc-400"
                              )}
                            >
                              {opt.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Notificações (Exclusivo para Usuários Internos) */}
                  <div className="space-y-2.5">
                    <Label
                      htmlFor="sheet-notif-octadesk"
                      className="flex items-center gap-2"
                    >
                      <Bell className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      Notificações
                    </Label>
                    <label
                      htmlFor="sheet-notif-octadesk"
                      className={cn(
                        "flex items-center justify-between gap-4 rounded-xl border p-3.5 transition-colors cursor-pointer",
                        notifOctadesk
                          ? "border-blue-500/45 bg-blue-500/10 dark:border-blue-500/40 dark:bg-blue-500/15"
                          : "border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:bg-zinc-900"
                      )}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                          Notificações do Octadesk (Windows)
                        </p>
                        <p className="text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          Ativa alertas nativos no Windows e avisos em tempo real
                          quando chegarem novas mensagens no Octadesk.
                        </p>
                      </div>

                      <span className="relative inline-flex shrink-0 items-center">
                        <input
                          id="sheet-notif-octadesk"
                          type="checkbox"
                          role="switch"
                          checked={notifOctadesk}
                          onChange={(e) => setNotifOctadesk(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            "relative inline-flex h-6 w-11 items-center rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600",
                            notifOctadesk
                              ? "bg-blue-600 dark:bg-blue-500"
                              : "bg-zinc-300 dark:bg-zinc-700"
                          )}
                        >
                          <span
                            className={cn(
                              "inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform",
                              notifOctadesk
                                ? "translate-x-5.5"
                                : "translate-x-0.5"
                            )}
                          />
                        </span>
                      </span>
                    </label>
                  </div>
                </>
              )}

              {/* Senha Padrão */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <KeyRound className="h-4 w-4 text-zinc-500" />
                      Senha Padrão do Sistema
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {sheetMode === "create" ? (
                        <>
                          O usuário receberá como senha padrão:{" "}
                          <code className="rounded bg-zinc-200 px-1.5 py-0.5 font-mono font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
                            {senhaPadrao}
                          </code>
                        </>
                      ) : (
                        <>
                          Redefine a senha de acesso para o padrão:{" "}
                          <code className="rounded bg-zinc-200 px-1.5 py-0.5 font-mono font-semibold text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100">
                            {senhaPadrao}
                          </code>
                        </>
                      )}
                    </p>
                  </div>

                  {sheetMode === "edit" && selectedUser && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resettingInSheet || !podeEditar}
                      onClick={() => handleResetPassword(selectedUser)}
                      title={
                        !podeEditar
                          ? "Sem permissão para redefinir senha (editar_usuario = true)"
                          : "Redefinir senha de acesso para o padrão"
                      }
                      className={cn(
                        "shrink-0",
                        !podeEditar &&
                          "opacity-50 cursor-not-allowed disabled:pointer-events-auto disabled:cursor-not-allowed"
                      )}
                    >
                      {resettingInSheet ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Resetando...
                        </>
                      ) : (
                        <>
                          <KeyRound className="h-3.5 w-3.5" />
                          Resetar Senha
                        </>
                      )}
                    </Button>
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
              form="usuario-sheet-form"
              disabled={
                submitting ||
                (sheetMode === "create" ? !podeCriar : !podeEditar)
              }
              title={
                sheetMode === "create" && !podeCriar
                  ? "Sem permissão: criar_usuario = true necessário"
                  : sheetMode === "edit" && !podeEditar
                  ? "Sem permissão: editar_usuario = true necessário"
                  : undefined
              }
              className={cn(
                (sheetMode === "create" ? !podeCriar : !podeEditar) &&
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
                  <UserPlus className="h-4 w-4" />
                  {config.createButtonLabel}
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
