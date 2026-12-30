"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Building2,
  Check,
  GitBranch,
  GripVertical,
  HelpCircle,
  Layers,
  Loader2,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { cn } from "@/lib/utils";
import {
  classifyCargoToNivelId,
  createDefaultNiveis,
  filterUensBySelectedDiretorias,
  getUserInitials,
  sanitizeMembros,
  sanitizeNiveis,
  wouldCreateCycle,
} from "@/lib/meu-time";
import { OrganogramaSheet } from "@/components/gerencia/meu-time/organograma-sheet";
import { NiveisSheet } from "@/components/gerencia/meu-time/niveis-sheet";
import { MembroCard } from "@/components/gerencia/meu-time/membro-card";
import { MembroConfigSheet } from "@/components/gerencia/meu-time/membro-config-sheet";

function cloneDraft(organograma) {
  if (!organograma) return null;
  return {
    id: organograma.id,
    nome: organograma.nome || "",
    descricao: organograma.descricao || "",
    diretoriaId: organograma.diretoriaId || null,
    diretoriaNome: organograma.diretoriaNome || null,
    niveis: sanitizeNiveis(organograma.niveis),
    membros: sanitizeMembros(organograma.membros, organograma.niveis),
  };
}

function areDraftsEqual(saved, draft) {
  if (!saved && !draft) return true;
  if (!saved || !draft) return false;
  return (
    JSON.stringify(sanitizeNiveis(saved.niveis)) ===
      JSON.stringify(sanitizeNiveis(draft.niveis)) &&
    JSON.stringify(sanitizeMembros(saved.membros, saved.niveis)) ===
      JSON.stringify(sanitizeMembros(draft.membros, draft.niveis))
  );
}

export function MeuTimeView() {
  const { apiFetch } = useApiAuth();

  const [loading, setLoading] = useState(true);
  const [organogramas, setOrganogramas] = useState([]);
  const [usuariosInternos, setUsuariosInternos] = useState([]);
  const [diretorias, setDiretorias] = useState([]);
  const [uens, setUens] = useState([]);
  const [podeEditar, setPodeEditar] = useState(false);

  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);

  // Filtros do painel de colaboradores internos
  const [poolSearch, setPoolSearch] = useState("");
  const [poolDiretoriaId, setPoolDiretoriaId] = useState("");
  const [poolUenId, setPoolUenId] = useState("");
  const [ocultarJaAdicionados, setOcultarJaAdicionados] = useState(true);

  // Drag and drop state
  const [dragPayload, setDragPayload] = useState(null); // { source: "pool" | "member", uid: string }
  const [dragOverTarget, setDragOverTarget] = useState(null);

  // Sheets e ações
  const [metaSheetOpen, setMetaSheetOpen] = useState(false);
  const [metaSheetMode, setMetaSheetMode] = useState("create");
  const [niveisSheetOpen, setNiveisSheetOpen] = useState(false);
  const [configMemberUid, setConfigMemberUid] = useState(null);
  const [submittingMeta, setSubmittingMeta] = useState(false);
  const [savingStructure, setSavingStructure] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const applyLoadedPayload = useCallback((data, preferredId = null) => {
    const listaOrgs = data.organogramas || [];
    setOrganogramas(listaOrgs);
    setUsuariosInternos(data.usuariosInternos || []);
    setDiretorias(data.diretorias || []);
    setUens(data.uens || []);
    setPodeEditar(Boolean(data.podeEditar));

    const found = preferredId
      ? listaOrgs.find((o) => o.id === preferredId)
      : null;
    const target = found || listaOrgs[0] || null;
    setSelectedId(target ? target.id : null);
    setDraft(target ? cloneDraft(target) : null);
  }, []);

  const fetchDados = useCallback(async () => {
    const response = await apiFetch("/api/gerencia/meu-time", {
      method: "GET",
      cache: "no-store",
    });
    const data = await response.json();
    return { ok: response.ok, data };
  }, [apiFetch]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const { ok, data } = await fetchDados();
      if (!ok) {
        toast.error("Erro ao carregar dados", {
          description:
            data.error || "Não foi possível carregar os organogramas.",
        });
        return;
      }
      applyLoadedPayload(data, selectedId);
    } catch {
      toast.error("Falha de conexão", {
        description:
          "Não foi possível conectar ao servidor para carregar o módulo Meu Time.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    fetchDados()
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          toast.error("Erro ao carregar dados", {
            description:
              data.error || "Não foi possível carregar os organogramas.",
          });
          setLoading(false);
          return;
        }
        applyLoadedPayload(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        toast.error("Falha de conexão", {
          description:
            "Não foi possível conectar ao servidor para carregar o módulo Meu Time.",
        });
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchDados, applyLoadedPayload]);

  const selectedSavedOrg = useMemo(
    () => organogramas.find((o) => o.id === selectedId) || null,
    [organogramas, selectedId]
  );

  const hasUnsavedChanges = useMemo(
    () => !areDraftsEqual(selectedSavedOrg, draft),
    [selectedSavedOrg, draft]
  );

  const usuariosMap = useMemo(() => {
    const map = new Map();
    for (const u of usuariosInternos) {
      map.set(u.uid, u);
    }
    return map;
  }, [usuariosInternos]);

  const memberUidSet = useMemo(() => {
    const set = new Set();
    if (!draft?.membros) return set;
    for (const m of draft.membros) {
      set.add(m.uid);
    }
    return set;
  }, [draft]);

  const handleSelectOrganograma = (org) => {
    if (!org || org.id === selectedId) return;
    if (hasUnsavedChanges) {
      toast.warning("Existem alterações não salvas", {
        description:
          "Salve ou descarte as alterações antes de trocar de organograma.",
      });
      return;
    }
    setConfirmDeleteId(null);
    setSelectedId(org.id);
    setDraft(cloneDraft(org));
  };

  // Filtros do Pool de Usuários Internos
  const diretoriaFilterOptions = useMemo(
    () =>
      diretorias.map((d) => ({
        value: d.id,
        label: d.nome,
        icon: Building2,
      })),
    [diretorias]
  );

  const uenFilterOptions = useMemo(() => {
    const filtered = poolDiretoriaId
      ? uens.filter((u) => u.diretoriaId === poolDiretoriaId)
      : uens;
    return filtered.map((u) => ({
      value: u.id,
      label: u.nome,
      description: u.diretoriaNome ? `Diretoria: ${u.diretoriaNome}` : undefined,
      icon: GitBranch,
    }));
  }, [uens, poolDiretoriaId]);

  const usuariosPoolFiltrados = useMemo(() => {
    const termo = poolSearch.trim().toLowerCase();
    return usuariosInternos.filter((u) => {
      if (ocultarJaAdicionados && memberUidSet.has(u.uid)) return false;

      if (poolDiretoriaId) {
        const dirObj = diretorias.find((d) => d.id === poolDiretoriaId);
        const matchId = u.diretoriaId === poolDiretoriaId;
        const matchNome =
          dirObj?.nome &&
          u.diretoriaNome &&
          u.diretoriaNome.toLowerCase() === dirObj.nome.toLowerCase();
        if (!matchId && !matchNome) return false;
      }

      if (poolUenId && u.uenId !== poolUenId) return false;

      if (termo) {
        const match =
          u.nome?.toLowerCase().includes(termo) ||
          u.email?.toLowerCase().includes(termo) ||
          u.cargo?.toLowerCase().includes(termo) ||
          u.uenNome?.toLowerCase().includes(termo) ||
          u.diretoriaNome?.toLowerCase().includes(termo);
        if (!match) return false;
      }

      return true;
    });
  }, [
    usuariosInternos,
    ocultarJaAdicionados,
    memberUidSet,
    poolDiretoriaId,
    diretorias,
    poolUenId,
    poolSearch,
  ]);

  const usuariosAdicionaveisFiltrados = useMemo(
    () => usuariosPoolFiltrados.filter((u) => !memberUidSet.has(u.uid)),
    [usuariosPoolFiltrados, memberUidSet]
  );

  // Agrupamento dos membros do rascunho por nível
  const membrosPorNivel = useMemo(() => {
    const map = new Map();
    if (!draft) return map;

    for (const n of draft.niveis) {
      map.set(n.id, []);
    }
    map.set("__sem_nivel__", []);

    for (const m of draft.membros) {
      if (!usuariosMap.has(m.uid)) continue;
      const key =
        m.nivelId && map.has(m.nivelId) ? m.nivelId : "__sem_nivel__";
      map.get(key).push(m);
    }

    for (const list of map.values()) {
      list.sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
    }

    return map;
  }, [draft, usuariosMap]);

  const subordinadosCountMap = useMemo(() => {
    const counts = new Map();
    if (!draft?.membros) return counts;
    for (const m of draft.membros) {
      if (!m?.superiorUid) continue;
      counts.set(m.superiorUid, (counts.get(m.superiorUid) || 0) + 1);
    }
    return counts;
  }, [draft]);

  // Ações de manipulação do rascunho
  const requireEditPermission = () => {
    if (podeEditar) return true;
    toast.error("Ação não permitida", {
      description: "Você não possui permissão para editar organogramas.",
    });
    return false;
  };

  const handleAddUser = (uid, explicitNivelId) => {
    if (!requireEditPermission() || !draft) return;
    const usuario = usuariosMap.get(uid);
    if (!usuario) return;

    const targetNivelId =
      explicitNivelId === undefined
        ? classifyCargoToNivelId(usuario.cargo, draft.niveis)
        : explicitNivelId;

    setDraft((prev) => {
      if (!prev) return prev;
      const alreadyExists = prev.membros.some((m) => m.uid === uid);
      if (alreadyExists) {
        return {
          ...prev,
          membros: sanitizeMembros(
            prev.membros.map((m) =>
              m.uid === uid
                ? { ...m, nivelId: targetNivelId, ordem: 99999 }
                : m
            ),
            prev.niveis
          ),
        };
      }

      const initialDirs = usuario.diretoriaNome ? [usuario.diretoriaNome] : [];
      const initialUens = filterUensBySelectedDiretorias(
        usuario.uenNome ? [usuario.uenNome] : [],
        initialDirs,
        uens
      );

      const nextMembros = [
        ...prev.membros,
        {
          uid,
          nivelId: targetNivelId,
          ordem: prev.membros.length,
          superiorUid: null,
          diretorias: initialDirs,
          uens: initialUens,
        },
      ];
      return {
        ...prev,
        membros: sanitizeMembros(nextMembros, prev.niveis),
      };
    });
  };

  const handleAddFilteredUsers = () => {
    if (!requireEditPermission() || !draft) return;
    if (usuariosAdicionaveisFiltrados.length === 0) return;

    let classificados = 0;
    const novos = usuariosAdicionaveisFiltrados.map((u, idx) => {
      const nivelId = classifyCargoToNivelId(u.cargo, draft.niveis);
      if (nivelId) classificados += 1;
      const initialDirs = u.diretoriaNome ? [u.diretoriaNome] : [];
      const initialUens = filterUensBySelectedDiretorias(
        u.uenNome ? [u.uenNome] : [],
        initialDirs,
        uens
      );
      return {
        uid: u.uid,
        nivelId,
        ordem: draft.membros.length + idx,
        superiorUid: null,
        diretorias: initialDirs,
        uens: initialUens,
      };
    });

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        membros: sanitizeMembros([...prev.membros, ...novos], prev.niveis),
      };
    });

    toast.success(`${novos.length} colaborador(es) adicionado(s)`, {
      description:
        classificados > 0
          ? `${classificados} pré-classificado(s) automaticamente pelo cargo.`
          : "Organize os cards nos níveis desejados.",
    });
  };

  const handleMoveMembroNivel = (uid, nextNivelId) => {
    if (!requireEditPermission() || !draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const nextMembros = prev.membros.map((m) =>
        m.uid === uid ? { ...m, nivelId: nextNivelId, ordem: 99999 } : m
      );
      return {
        ...prev,
        membros: sanitizeMembros(nextMembros, prev.niveis),
      };
    });
  };

  const handleMoveMembroWithinNivel = (uid, direction) => {
    if (!requireEditPermission() || !draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const target = prev.membros.find((m) => m.uid === uid);
      if (!target) return prev;

      const sameBucket = prev.membros
        .filter((m) => (m.nivelId || null) === (target.nivelId || null))
        .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

      const idx = sameBucket.findIndex((m) => m.uid === uid);
      const swapIdx = idx + direction;
      if (idx === -1 || swapIdx < 0 || swapIdx >= sameBucket.length) {
        return prev;
      }

      const reordered = [...sameBucket];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(swapIdx, 0, moved);

      const ordemMap = new Map();
      reordered.forEach((m, i) => ordemMap.set(m.uid, i));

      const nextMembros = prev.membros.map((m) =>
        ordemMap.has(m.uid) ? { ...m, ordem: ordemMap.get(m.uid) } : m
      );
      return {
        ...prev,
        membros: sanitizeMembros(nextMembros, prev.niveis),
      };
    });
  };

  const handleChangeSuperior = (uid, superiorUid) => {
    if (!requireEditPermission() || !draft) return;
    if (
      superiorUid &&
      wouldCreateCycle(draft.membros, uid, superiorUid)
    ) {
      toast.error("Vínculo inválido", {
        description:
          "Este vínculo criaria um ciclo hierárquico entre os colaboradores.",
      });
      return;
    }

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        membros: prev.membros.map((m) =>
          m.uid === uid ? { ...m, superiorUid: superiorUid || null } : m
        ),
      };
    });
  };

  const handleApplyMemberConfig = (
    uid,
    { nivelId, superiorUid, diretorias: nextDirs, uens: nextUens, alterEgo }
  ) => {
    if (!requireEditPermission() || !draft) return;
    if (superiorUid && wouldCreateCycle(draft.membros, uid, superiorUid)) {
      toast.error("Vínculo inválido", {
        description:
          "Este vínculo criaria um ciclo hierárquico entre os colaboradores.",
      });
      return;
    }

    setDraft((prev) => {
      if (!prev) return prev;
      const dirs = Array.isArray(nextDirs) ? nextDirs : [];
      const validUens = filterUensBySelectedDiretorias(
        Array.isArray(nextUens) ? nextUens : [],
        dirs,
        uens
      );
      const updated = prev.membros.map((m) =>
        m.uid === uid
          ? {
              ...m,
              nivelId: nivelId || null,
              superiorUid: superiorUid || null,
              diretorias: dirs,
              uens: validUens,
              alterEgo: alterEgo ?? null,
            }
          : m
      );
      return {
        ...prev,
        membros: sanitizeMembros(updated, prev.niveis),
      };
    });
  };

  const handleRemoveMembro = (uid) => {
    if (!requireEditPermission() || !draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const filtered = prev.membros
        .filter((m) => m.uid !== uid)
        .map((m) => (m.superiorUid === uid ? { ...m, superiorUid: null } : m));
      return {
        ...prev,
        membros: sanitizeMembros(filtered, prev.niveis),
      };
    });
  };

  const handleMoveNivelInline = (index, direction) => {
    if (!requireEditPermission() || !draft) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= draft.niveis.length) return;

    setDraft((prev) => {
      if (!prev) return prev;
      const next = [...prev.niveis];
      const [item] = next.splice(index, 1);
      next.splice(targetIndex, 0, item);
      return {
        ...prev,
        niveis: next.map((n, idx) => ({ ...n, ordem: idx })),
      };
    });
  };

  const handleAutoClassifyAll = () => {
    if (!requireEditPermission() || !draft) return;
    if (draft.membros.length === 0) return;

    let atualizados = 0;
    const nextMembros = draft.membros.map((m) => {
      const u = usuariosMap.get(m.uid);
      if (!u) return m;
      const suggested = classifyCargoToNivelId(u.cargo, draft.niveis);
      if (suggested && suggested !== m.nivelId) {
        atualizados += 1;
        return { ...m, nivelId: suggested };
      }
      return m;
    });

    setDraft((prev) =>
      prev
        ? { ...prev, membros: sanitizeMembros(nextMembros, prev.niveis) }
        : prev
    );

    if (atualizados > 0) {
      toast.success("Classificação automática aplicada", {
        description: `${atualizados} card(s) realocado(s) conforme o cargo cadastrado.`,
      });
    } else {
      toast.info("Nenhuma alteração necessária", {
        description:
          "Todos os cards compatíveis já estão nos níveis correspondentes ao cargo.",
      });
    }
  };

  const handleApplyNiveis = (nextNiveis) => {
    if (!requireEditPermission() || !draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const sanitizedNiveis = sanitizeNiveis(nextNiveis);
      return {
        ...prev,
        niveis: sanitizedNiveis,
        membros: sanitizeMembros(prev.membros, sanitizedNiveis),
      };
    });
  };

  // Drag and Drop Handlers
  const handlePoolDragStart = (e, uid) => {
    if (!podeEditar) {
      e.preventDefault();
      return;
    }
    setDragPayload({ source: "pool", uid });
    e.dataTransfer.setData("text/plain", uid);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleMemberDragStart = (e, uid) => {
    if (!podeEditar) {
      e.preventDefault();
      return;
    }
    setDragPayload({ source: "member", uid });
    e.dataTransfer.setData("text/plain", uid);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnd = () => {
    setDragPayload(null);
    setDragOverTarget(null);
  };

  const handleDragOverTarget = (e, targetKey) => {
    if (!podeEditar || !dragPayload) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverTarget !== targetKey) {
      setDragOverTarget(targetKey);
    }
  };

  const handleDragLeaveTarget = (e, targetKey) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      if (dragOverTarget === targetKey) {
        setDragOverTarget(null);
      }
    }
  };

  const handleDropOnNivel = (e, targetNivelId) => {
    if (!podeEditar) return;
    e.preventDefault();
    const uid = dragPayload?.uid || e.dataTransfer.getData("text/plain");
    if (uid) {
      if (dragPayload?.source === "member") {
        handleMoveMembroNivel(uid, targetNivelId);
      } else {
        handleAddUser(uid, targetNivelId);
      }
    }
    setDragPayload(null);
    setDragOverTarget(null);
  };

  const handleDropOnPool = (e) => {
    if (!podeEditar) return;
    e.preventDefault();
    const uid = dragPayload?.uid || e.dataTransfer.getData("text/plain");
    if (uid && dragPayload?.source === "member") {
      handleRemoveMembro(uid);
    }
    setDragPayload(null);
    setDragOverTarget(null);
  };

  // Persistência na API
  const handleSaveStructure = async () => {
    if (!requireEditPermission() || !draft) return;
    setSavingStructure(true);
    try {
      const response = await apiFetch("/api/gerencia/meu-time", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          niveis: draft.niveis,
          membros: draft.membros,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(data.title || "Erro ao salvar organização", {
          description:
            data.error || "Não foi possível salvar a estrutura do organograma.",
        });
        return;
      }

      const updated = data.organograma;
      setOrganogramas((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
      setDraft(cloneDraft(updated));
      toast.success("Organização salva", {
        description: `O organograma "${updated.nome}" foi atualizado com sucesso.`,
      });
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao salvar a organização no servidor.",
      });
    } finally {
      setSavingStructure(false);
    }
  };

  const handleSubmitMetaSheet = async (payload) => {
    if (!requireEditPermission()) return;
    setSubmittingMeta(true);

    try {
      if (metaSheetMode === "create") {
        const response = await apiFetch("/api/gerencia/meu-time", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            niveis: createDefaultNiveis(),
          }),
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao criar organograma", {
            description: data.error || "Verifique os dados informados.",
          });
          return;
        }

        const created = data.organograma;
        setOrganogramas((prev) =>
          [...prev, created].sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR")
          )
        );
        setSelectedId(created.id);
        setDraft(cloneDraft(created));
        setMetaSheetOpen(false);

        toast.success("Organograma criado", {
          description:
            created.membros?.length > 0
              ? `"${created.nome}" criado com ${created.membros.length} colaborador(es) pré-classificado(s).`
              : `"${created.nome}" pronto para receber colaboradores.`,
        });
      } else if (draft) {
        const response = await apiFetch("/api/gerencia/meu-time", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: draft.id,
            nome: payload.nome,
            descricao: payload.descricao,
            diretoriaId: payload.diretoriaId,
          }),
        });
        const data = await response.json();

        if (!response.ok) {
          toast.error(data.title || "Erro ao atualizar organograma", {
            description: data.error || "Não foi possível salvar as alterações.",
          });
          return;
        }

        const updated = data.organograma;
        setOrganogramas((prev) =>
          prev
            .map((o) => (o.id === updated.id ? updated : o))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        );
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                nome: updated.nome,
                descricao: updated.descricao,
                diretoriaId: updated.diretoriaId,
                diretoriaNome: updated.diretoriaNome,
              }
            : cloneDraft(updated)
        );
        setMetaSheetOpen(false);
        toast.success("Informações atualizadas", {
          description: `Dados de "${updated.nome}" salvos com sucesso.`,
        });
      }
    } catch {
      toast.error("Erro de comunicação", {
        description: "Não foi possível comunicar com o servidor.",
      });
    } finally {
      setSubmittingMeta(false);
    }
  };

  const handleDeleteOrganograma = async (orgId) => {
    if (!requireEditPermission() || !orgId) return;
    setDeletingId(orgId);
    try {
      const response = await apiFetch("/api/gerencia/meu-time", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orgId }),
      });
      const data = await response.json();

      if (!response.ok) {
        toast.error(data.title || "Erro ao excluir organograma", {
          description: data.error || "Não foi possível remover o organograma.",
        });
        return;
      }

      const remaining = organogramas.filter((o) => o.id !== orgId);
      setOrganogramas(remaining);
      setConfirmDeleteId(null);

      if (selectedId === orgId) {
        const nextOrg = remaining[0] || null;
        setSelectedId(nextOrg ? nextOrg.id : null);
        setDraft(nextOrg ? cloneDraft(nextOrg) : null);
      }

      toast.info("Organograma removido");
    } catch {
      toast.error("Erro de comunicação", {
        description: "Falha ao excluir o organograma.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const membrosSemNivel = membrosPorNivel.get("__sem_nivel__") || [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 space-y-6">
      {/* Cabeçalho */}
      <motion.div
        data-tour="meu-time-header"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-6 dark:border-zinc-800"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            <span>Gerência</span>
            <span>&bull;</span>
            <span>Meu Time</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-3">
            <UsersRound className="h-7 w-7 text-zinc-700 dark:text-zinc-300" />
            Meu Time &amp; Organogramas
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Organize os cards dos colaboradores internos em níveis hierárquicos de cargo e defina vínculos opcionais de reporte direto.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>

          <Button
            type="button"
            data-tour="meu-time-novo"
            disabled={!podeEditar}
            onClick={() => {
              if (!requireEditPermission()) return;
              setMetaSheetMode("create");
              setMetaSheetOpen(true);
            }}
            title={
              !podeEditar
                ? "Você não possui permissão para criar organogramas"
                : "Criar novo organograma"
            }
          >
            <Plus className="h-4 w-4" />
            Novo Organograma
          </Button>
        </div>
      </motion.div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 text-zinc-500 dark:text-zinc-400 gap-3">
          <Loader2 className="h-7 w-7 animate-spin" />
          <span className="text-xs">
            Carregando organogramas e colaboradores internos...
          </span>
        </div>
      ) : organogramas.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <Card data-tour="meu-time-vazio" className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center space-y-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                <Network className="h-7 w-7 text-zinc-500 dark:text-zinc-400" />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                  Nenhum organograma organizado ainda
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Crie o primeiro organograma para agrupar colaboradores internos por nível de cargo (CEO, Diretor, Coordenador, Supervisor, Analista, Assistente, Jovem Aprendiz) e definir a quem cada pessoa reporta.
                </p>
              </div>
              <Button
                type="button"
                disabled={!podeEditar}
                onClick={() => {
                  if (!requireEditPermission()) return;
                  setMetaSheetMode("create");
                  setMetaSheetOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Criar Primeiro Organograma
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      ) : (
        <>
          {/* Seletor de Organogramas + Barra de Ações do Organograma Ativo */}
          <motion.div
            data-tour="meu-time-controles"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.05 }}
            className="space-y-4"
          >
            {/* Abas dos Organogramas */}
            <div className="flex flex-wrap items-center gap-2">
              {organogramas.map((org) => {
                const isActive = org.id === selectedId;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => handleSelectOrganograma(org)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer",
                      isActive
                        ? "border-zinc-900 bg-zinc-900 text-zinc-50 shadow-xs dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                        : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    )}
                  >
                    <Network className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span>{org.nome}</span>
                    {org.diretoriaNome && (
                      <span
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                          isActive
                            ? "bg-white/15 text-current dark:bg-black/15"
                            : "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"
                        )}
                      >
                        {org.diretoriaNome}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                        isActive
                          ? "bg-white/20 text-current dark:bg-black/15"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {org.membros?.length || 0}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Barra de Controle do Organograma Selecionado */}
            {draft && (
              <Card className="border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 shadow-xs">
                <CardHeader className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg truncate">
                          {draft.nome}
                        </CardTitle>
                        {draft.diretoriaNome && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                            <Building2 className="h-3 w-3" />
                            Ref.: {draft.diretoriaNome}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                          <Users className="h-3 w-3" />
                          {draft.membros.length} colaborador(es)
                        </span>
                        {hasUnsavedChanges && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Alterações não salvas
                          </span>
                        )}
                      </div>
                      <CardDescription className="text-xs">
                        {draft.descricao ||
                          "Organize os colaboradores por ordem hierárquica de cargo e defina os superiores diretos. A visualização em árvore será exibida em página dedicada."}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!podeEditar}
                        onClick={() => {
                          if (!requireEditPermission()) return;
                          setMetaSheetMode("edit");
                          setMetaSheetOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar Info
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={!podeEditar}
                        onClick={() => {
                          if (!requireEditPermission()) return;
                          setNiveisSheetOpen(true);
                        }}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        Gerenciar Níveis
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={!podeEditar || draft.membros.length === 0}
                        onClick={handleAutoClassifyAll}
                        title="Classifica os cards nos níveis correspondentes ao cargo cadastrado"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Auto-classificar
                      </Button>

                      {confirmDeleteId === draft.id ? (
                        <div className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1">
                          <span className="text-[11px] font-semibold text-red-700 dark:text-red-300 px-1">
                            Excluir?
                          </span>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={deletingId === draft.id}
                            onClick={() => handleDeleteOrganograma(draft.id)}
                            className="h-6 px-2 text-[11px]"
                          >
                            {deletingId === draft.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Confirmar"
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-2 text-[11px]"
                          >
                            Não
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!podeEditar}
                          onClick={() => {
                            if (!requireEditPermission()) return;
                            setConfirmDeleteId(draft.id);
                          }}
                          title="Excluir este organograma"
                          className="text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      {hasUnsavedChanges && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={savingStructure}
                          onClick={() => setDraft(cloneDraft(selectedSavedOrg))}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Descartar
                        </Button>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          !podeEditar || savingStructure || !hasUnsavedChanges
                        }
                        onClick={handleSaveStructure}
                      >
                        {savingStructure ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Salvando...
                          </>
                        ) : (
                          <>
                            <Save className="h-3.5 w-3.5" />
                            Salvar Organização
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
              </Card>
            )}
          </motion.div>

          {/* Área de Trabalho: Pool de Internos (Esq) + Faixas de Nível Hierárquico (Dir) */}
          {draft && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* COLUNA ESQUERDA: COLABORADORES INTERNOS */}
              <div
                data-tour="meu-time-pool"
                onDragOver={(e) => handleDragOverTarget(e, "pool")}
                onDragLeave={(e) => handleDragLeaveTarget(e, "pool")}
                onDrop={handleDropOnPool}
                className={cn(
                  "lg:col-span-4 lg:sticky lg:top-6 rounded-xl border bg-white p-4 shadow-xs transition-all dark:bg-zinc-950 space-y-3",
                  dragOverTarget === "pool" && dragPayload?.source === "member"
                    ? "border-red-500 bg-red-500/5 dark:border-red-400"
                    : "border-zinc-200/90 dark:border-zinc-800/90"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                      Colaboradores Internos
                    </h2>
                  </div>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                    {usuariosPoolFiltrados.length}
                  </span>
                </div>

                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Apenas usuários internos ativos. Arraste para um nível ao lado ou clique em <strong>Adicionar</strong> (classifica automaticamente pelo cargo).
                </p>

                {/* Filtros do Pool */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                    <Input
                      type="search"
                      placeholder="Buscar nome, e-mail ou cargo..."
                      value={poolSearch}
                      onChange={(e) => setPoolSearch(e.target.value)}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
                    <SearchableSelect
                      value={poolDiretoriaId}
                      onValueChange={(val) => {
                        setPoolDiretoriaId(val || "");
                        setPoolUenId("");
                      }}
                      options={diretoriaFilterOptions}
                      placeholder="Diretoria..."
                      searchPlaceholder="Filtrar diretoria..."
                      emptyMessage="Nenhuma diretoria."
                      clearOptionLabel="Todas as diretorias"
                      clearOptionValue=""
                      allowClear
                      className="h-8 px-2.5 text-xs"
                    />

                    <SearchableSelect
                      value={poolUenId}
                      onValueChange={(val) => setPoolUenId(val || "")}
                      options={uenFilterOptions}
                      placeholder="UEN..."
                      searchPlaceholder="Filtrar UEN..."
                      emptyMessage="Nenhuma UEN."
                      clearOptionLabel="Todas as UENs"
                      clearOptionValue=""
                      allowClear
                      className="h-8 px-2.5 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOcultarJaAdicionados((prev) => !prev)
                      }
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      <span
                        className={cn(
                          "flex h-3.5 w-3.5 items-center justify-center rounded border transition-colors",
                          ocultarJaAdicionados
                            ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                            : "border-zinc-300 dark:border-zinc-700"
                        )}
                      >
                        {ocultarJaAdicionados && (
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        )}
                      </span>
                      Ocultar já adicionados
                    </button>

                    {podeEditar && usuariosAdicionaveisFiltrados.length > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleAddFilteredUsers}
                        className="h-7 px-2 text-[11px]"
                      >
                        <UserPlus className="h-3 w-3" />
                        Adicionar ({usuariosAdicionaveisFiltrados.length})
                      </Button>
                    )}
                  </div>
                </div>

                {/* Lista de Cards do Pool */}
                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5 pt-1">
                  {usuariosPoolFiltrados.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 py-10 px-4 text-center dark:border-zinc-800">
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Nenhum colaborador interno disponível com os filtros atuais.
                      </p>
                      {ocultarJaAdicionados && memberUidSet.size > 0 && (
                        <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                          Desmarque &ldquo;Ocultar já adicionados&rdquo; para visualizar os membros já alocados.
                        </p>
                      )}
                    </div>
                  ) : (
                    usuariosPoolFiltrados.map((u) => {
                      const jaNoTime = memberUidSet.has(u.uid);
                      const isBeingDragged =
                        dragPayload?.source === "pool" &&
                        dragPayload?.uid === u.uid;

                      return (
                        <div
                          key={u.uid}
                          draggable={podeEditar && !jaNoTime}
                          onDragStart={(e) => handlePoolDragStart(e, u.uid)}
                          onDragEnd={handleDragEnd}
                          className={cn(
                            "rounded-xl border border-zinc-200/90 bg-zinc-50/50 p-2.5 transition-all dark:border-zinc-800 dark:bg-zinc-900/30",
                            podeEditar && !jaNoTime
                              ? "cursor-grab active:cursor-grabbing hover:border-zinc-400 hover:bg-white dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
                              : "opacity-75",
                            isBeingDragged && "opacity-40 scale-95"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              {podeEditar && !jaNoTime && (
                                <GripVertical className="mt-1.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                              )}
                              {u.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={u.avatarUrl}
                                  alt={u.nome}
                                  className="h-8 w-8 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                                />
                              ) : (
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-[11px] font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                  {getUserInitials(u.nome)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {u.nome}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {u.cargo || "Cargo não informado"}
                                </p>
                              </div>
                            </div>

                            {jaNoTime ? (
                              <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                No time
                              </span>
                            ) : (
                              podeEditar && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleAddUser(u.uid)}
                                  className="h-7 px-2 text-[11px] shrink-0"
                                  title="Adicionar e pré-classificar pelo cargo"
                                >
                                  <Plus className="h-3 w-3" />
                                  Adicionar
                                </Button>
                              )
                            )}
                          </div>

                          {(u.diretoriaNome || u.uenNome) && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {u.diretoriaNome && (
                                <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 border border-zinc-200/80 dark:bg-zinc-950 dark:text-zinc-400 dark:border-zinc-800">
                                  <Building2 className="h-2.5 w-2.5 opacity-70" />
                                  {u.diretoriaNome}
                                </span>
                              )}
                              {u.uenNome && (
                                <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 border border-zinc-200/80 dark:bg-zinc-950 dark:text-zinc-400 dark:border-zinc-800">
                                  <GitBranch className="h-2.5 w-2.5 opacity-70" />
                                  {u.uenNome}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* COLUNA DIREITA: FAIXAS DE NÍVEL DE CARGO */}
              <div data-tour="meu-time-niveis" className="lg:col-span-8 space-y-3.5">
                {draft.niveis.map((nivel, nivelIndex) => {
                  const membrosDoNivel = membrosPorNivel.get(nivel.id) || [];
                  const isOver = dragOverTarget === nivel.id;

                  return (
                    <div
                      key={nivel.id}
                      onDragOver={(e) => handleDragOverTarget(e, nivel.id)}
                      onDragLeave={(e) => handleDragLeaveTarget(e, nivel.id)}
                      onDrop={(e) => handleDropOnNivel(e, nivel.id)}
                      className={cn(
                        "rounded-xl border transition-all",
                        isOver
                          ? "border-zinc-900 bg-zinc-100/80 ring-2 ring-zinc-900/15 dark:border-zinc-100 dark:bg-zinc-900/80 dark:ring-zinc-100/15"
                          : "border-zinc-200/90 bg-white dark:border-zinc-800/90 dark:bg-zinc-950"
                      )}
                    >
                      {/* Cabeçalho do Nível */}
                      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 dark:border-zinc-900">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-zinc-900 px-1.5 text-[11px] font-bold text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950">
                            {nivelIndex + 1}º
                          </span>
                          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                            {nivel.nome}
                          </h3>
                          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                            {membrosDoNivel.length}
                          </span>
                        </div>

                        {podeEditar && (
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={nivelIndex === 0}
                              onClick={() =>
                                handleMoveNivelInline(nivelIndex, -1)
                              }
                              title="Subir nível na ordem hierárquica"
                              className="h-7 w-7 p-0 text-zinc-500"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={nivelIndex === draft.niveis.length - 1}
                              onClick={() =>
                                handleMoveNivelInline(nivelIndex, 1)
                              }
                              title="Descer nível na ordem hierárquica"
                              className="h-7 w-7 p-0 text-zinc-500"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </div>

                      {/* Área de Cards do Nível */}
                      <div className="p-3.5">
                        {membrosDoNivel.length === 0 ? (
                          <div
                            className={cn(
                              "flex items-center justify-center rounded-lg border border-dashed py-4 px-3 text-center transition-colors",
                              isOver
                                ? "border-zinc-500 bg-white/70 dark:border-zinc-400 dark:bg-zinc-950/70"
                                : "border-zinc-200/80 bg-zinc-50/40 dark:border-zinc-800/80 dark:bg-zinc-900/20"
                            )}
                          >
                            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                              Arraste cards de colaboradores para o nível{" "}
                              <strong className="font-semibold text-zinc-600 dark:text-zinc-300">
                                {nivel.nome}
                              </strong>
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                            {membrosDoNivel.map((membro, cardIdx) => {
                              const usuario = usuariosMap.get(membro.uid);
                              if (!usuario) return null;
                              return (
                                <MembroCard
                                  key={membro.uid}
                                  membro={membro}
                                  usuario={usuario}
                                  niveis={draft.niveis}
                                  nivelIndex={nivelIndex}
                                  allMembros={draft.membros}
                                  usuariosMap={usuariosMap}
                                  subordinadosCount={
                                    subordinadosCountMap.get(membro.uid) || 0
                                  }
                                  canMoveLeft={cardIdx > 0}
                                  canMoveRight={
                                    cardIdx < membrosDoNivel.length - 1
                                  }
                                  podeEditar={podeEditar}
                                  isDragging={
                                    dragPayload?.source === "member" &&
                                    dragPayload?.uid === membro.uid
                                  }
                                  onDragStart={handleMemberDragStart}
                                  onDragEnd={handleDragEnd}
                                  onChangeNivel={handleMoveMembroNivel}
                                  onMoveInNivel={handleMoveMembroWithinNivel}
                                  onChangeSuperior={handleChangeSuperior}
                                  onOpenConfig={(uid) => setConfigMemberUid(uid)}
                                  onRemove={handleRemoveMembro}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Faixa de cards sem nível definido (exibida quando existem cards não classificados ou durante arrasto) */}
                {(membrosSemNivel.length > 0 || dragPayload) && (
                  <div
                    onDragOver={(e) => handleDragOverTarget(e, "__sem_nivel__")}
                    onDragLeave={(e) =>
                      handleDragLeaveTarget(e, "__sem_nivel__")
                    }
                    onDrop={(e) => handleDropOnNivel(e, null)}
                    className={cn(
                      "rounded-xl border border-dashed transition-all",
                      dragOverTarget === "__sem_nivel__"
                        ? "border-amber-500 bg-amber-500/10"
                        : "border-amber-500/35 bg-amber-500/5 dark:bg-amber-500/5"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-amber-500/20 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Sem Nível Definido
                        </h3>
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                          {membrosSemNivel.length}
                        </span>
                      </div>
                      <span className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
                        Classifique estes cards em um dos níveis acima
                      </span>
                    </div>

                    <div className="p-3.5">
                      {membrosSemNivel.length === 0 ? (
                        <p className="py-2 text-center text-[11px] text-amber-700/70 dark:text-amber-300/70">
                          Solte aqui para deixar o colaborador temporariamente sem nível definido.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                          {membrosSemNivel.map((membro, cardIdx) => {
                            const usuario = usuariosMap.get(membro.uid);
                            if (!usuario) return null;
                            return (
                              <MembroCard
                                key={membro.uid}
                                membro={membro}
                                usuario={usuario}
                                niveis={draft.niveis}
                                nivelIndex={-1}
                                allMembros={draft.membros}
                                usuariosMap={usuariosMap}
                                subordinadosCount={
                                  subordinadosCountMap.get(membro.uid) || 0
                                }
                                canMoveLeft={cardIdx > 0}
                                canMoveRight={
                                  cardIdx < membrosSemNivel.length - 1
                                }
                                podeEditar={podeEditar}
                                isDragging={
                                  dragPayload?.source === "member" &&
                                  dragPayload?.uid === membro.uid
                                }
                                onDragStart={handleMemberDragStart}
                                onDragEnd={handleDragEnd}
                                onChangeNivel={handleMoveMembroNivel}
                                onMoveInNivel={handleMoveMembroWithinNivel}
                                onChangeSuperior={handleChangeSuperior}
                                onOpenConfig={(uid) => setConfigMemberUid(uid)}
                                onRemove={handleRemoveMembro}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Sheet Criar / Editar Metadados do Organograma */}
      <OrganogramaSheet
        open={metaSheetOpen}
        onOpenChange={setMetaSheetOpen}
        mode={metaSheetMode}
        initialData={metaSheetMode === "edit" ? draft : null}
        diretorias={diretorias}
        submitting={submittingMeta}
        onSubmit={handleSubmitMetaSheet}
      />

      {/* Sheet Gerenciar Níveis Hierárquicos */}
      <NiveisSheet
        open={niveisSheetOpen}
        onOpenChange={setNiveisSheetOpen}
        niveis={draft?.niveis || []}
        membros={draft?.membros || []}
        onApply={handleApplyNiveis}
      />

      {/* Sheet Configurar Múltiplas Diretorias / UENs do Colaborador no Time */}
      <MembroConfigSheet
        open={Boolean(configMemberUid)}
        onOpenChange={(open) => {
          if (!open) setConfigMemberUid(null);
        }}
        membro={
          draft?.membros?.find((m) => m.uid === configMemberUid) || null
        }
        usuario={configMemberUid ? usuariosMap.get(configMemberUid) : null}
        niveis={draft?.niveis || []}
        allMembros={draft?.membros || []}
        usuariosMap={usuariosMap}
        diretoriasCatalogo={diretorias}
        uensCatalogo={uens}
        onApply={handleApplyMemberConfig}
      />
    </div>
  );
}
