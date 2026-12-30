"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  Camera,
  Check,
  GitBranch,
  Layers,
  Link2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AvatarCropDialog } from "@/components/conta/avatar-crop-dialog";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  AVATAR_ALLOWED_MIME_TYPES,
  AVATAR_MAX_SOURCE_BYTES,
} from "@/lib/conta";
import { cn } from "@/lib/utils";
import {
  filterUensBySelectedDiretorias,
  getDescendantUids,
  getUserInitials,
  sanitizeAlterEgo,
  sanitizeStringTagList,
} from "@/lib/meu-time";
import { TimeMemberTcgCard } from "@/components/time/tcg-card";

export function MembroConfigSheet({
  open,
  onOpenChange,
  membro,
  usuario,
  niveis = [],
  allMembros = [],
  usuariosMap,
  diretoriasCatalogo = [],
  uensCatalogo = [],
  onApply,
}) {
  const { apiFetch } = useApiAuth();
  const fileInputRef = useRef(null);

  const [prevKey, setPrevKey] = useState("");
  const currentKey = open && membro ? `${membro.uid}:${open}` : "";

  const [activeTab, setActiveTab] = useState("corp"); // "corp" | "alter-ego"
  const [nivelId, setNivelId] = useState("");
  const [superiorUid, setSuperiorUid] = useState("");
  const [diretoriasSelecionadas, setDiretoriasSelecionadas] = useState([]);
  const [uensSelecionadas, setUensSelecionadas] = useState([]);
  const [uenSearch, setUenSearch] = useState("");

  // Campos Alter Ego (ShowTime)
  const [alterEgoAtivo, setAlterEgoAtivo] = useState(false);
  const [alterEgoNome, setAlterEgoNome] = useState("");
  const [alterEgoCargo, setAlterEgoCargo] = useState("");
  const [alterEgoFotoUrl, setAlterEgoFotoUrl] = useState("");
  const [alterEgoOverall, setAlterEgoOverall] = useState("");
  const [alterEgoHabilidade, setAlterEgoHabilidade] = useState("");

  // Upload e recorte de foto do Alter Ego
  const [cropTarget, setCropTarget] = useState(null);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  const activeObjectUrl = cropTarget?.src || null;
  useEffect(() => {
    return () => {
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [activeObjectUrl]);

  if (currentKey && currentKey !== prevKey) {
    setPrevKey(currentKey);
    const initialDirs = Array.isArray(membro?.diretorias)
      ? sanitizeStringTagList(membro.diretorias)
      : usuario?.diretoriaNome
      ? [usuario.diretoriaNome]
      : [];
    const rawInitialUens = Array.isArray(membro?.uens)
      ? sanitizeStringTagList(membro.uens)
      : usuario?.uenNome
      ? [usuario.uenNome]
      : [];
    const ae = membro?.alterEgo || null;

    setActiveTab("corp");
    setNivelId(membro?.nivelId || "");
    setSuperiorUid(membro?.superiorUid || "");
    setDiretoriasSelecionadas(initialDirs);
    setUensSelecionadas(
      filterUensBySelectedDiretorias(rawInitialUens, initialDirs, uensCatalogo)
    );
    setUenSearch("");

    setAlterEgoAtivo(Boolean(ae?.ativo));
    setAlterEgoNome(ae?.nome || "");
    setAlterEgoCargo(ae?.cargo || "");
    setAlterEgoFotoUrl(ae?.fotoUrl || "");
    setAlterEgoOverall(
      ae?.overall !== null && ae?.overall !== undefined
        ? String(ae.overall)
        : ""
    );
    setAlterEgoHabilidade(ae?.habilidade || "");
    setCropTarget(null);
  } else if (!open && prevKey) {
    setPrevKey("");
  }

  const nivelOptions = useMemo(
    () =>
      niveis.map((n, idx) => ({
        value: n.id,
        label: `${idx + 1}º • ${n.nome}`,
        icon: Layers,
      })),
    [niveis]
  );

  const superiorOptions = useMemo(() => {
    if (!membro) return [];
    const nivelNomeMap = new Map(niveis.map((n) => [n.id, n.nome]));
    const nivelOrderMap = new Map(niveis.map((n, idx) => [n.id, idx]));
    const descendants = getDescendantUids(allMembros, membro.uid);
    const candidates = [];

    for (const other of allMembros) {
      if (!other?.uid || other.uid === membro.uid) continue;
      if (descendants.has(other.uid)) continue;
      const u = usuariosMap?.get(other.uid);
      if (!u) continue;

      const order = other.nivelId
        ? nivelOrderMap.get(other.nivelId) ?? 999
        : 999;
      const nivelLabel = other.nivelId ? nivelNomeMap.get(other.nivelId) : null;

      candidates.push({
        value: other.uid,
        label: u.nome,
        description: [nivelLabel, u.cargo].filter(Boolean).join(" • "),
        _order: order,
      });
    }

    candidates.sort((a, b) => {
      if (a._order !== b._order) return a._order - b._order;
      return a.label.localeCompare(b.label, "pt-BR");
    });

    return candidates.map((c) => ({
      value: c.value,
      label: c.label,
      description: c.description,
    }));
  }, [membro, niveis, allMembros, usuariosMap]);

  const uensPorDiretoriaSelecionada = useMemo(() => {
    if (diretoriasSelecionadas.length === 0) return [];
    const q = uenSearch.trim().toLowerCase();

    return diretoriasSelecionadas.map((dirNome) => {
      const dirKey = dirNome.toLowerCase();
      const matchedUens = uensCatalogo.filter((u) => {
        const uDirKey = (u.diretoriaNome || "").trim().toLowerCase();
        if (uDirKey !== dirKey) return false;
        if (!q) return true;
        return (
          u.nome?.toLowerCase().includes(q) ||
          u.diretoriaNome?.toLowerCase().includes(q)
        );
      });

      return {
        diretoriaNome: dirNome,
        uens: matchedUens,
      };
    });
  }, [diretoriasSelecionadas, uensCatalogo, uenSearch]);

  const handleToggleDiretoria = (dirNome) => {
    const trimmed = typeof dirNome === "string" ? dirNome.trim() : "";
    if (!trimmed) return;
    const exists = diretoriasSelecionadas.some(
      (item) => item.toLowerCase() === trimmed.toLowerCase()
    );

    const nextDirs = exists
      ? diretoriasSelecionadas.filter(
          (item) => item.toLowerCase() !== trimmed.toLowerCase()
        )
      : sanitizeStringTagList([...diretoriasSelecionadas, trimmed]);

    setDiretoriasSelecionadas(nextDirs);
    setUensSelecionadas((prevUens) =>
      filterUensBySelectedDiretorias(prevUens, nextDirs, uensCatalogo)
    );
  };

  const handleToggleUen = (uenObj) => {
    if (!uenObj?.nome) return;
    const uDirKey = (uenObj.diretoriaNome || "").trim().toLowerCase();
    const diretoriaPermitida = diretoriasSelecionadas.some(
      (d) => d.toLowerCase() === uDirKey
    );
    if (!diretoriaPermitida) return;

    const exists = uensSelecionadas.some(
      (item) => item.toLowerCase() === uenObj.nome.toLowerCase()
    );
    const nextUens = exists
      ? uensSelecionadas.filter(
          (item) => item.toLowerCase() !== uenObj.nome.toLowerCase()
        )
      : sanitizeStringTagList([...uensSelecionadas, uenObj.nome]);

    setUensSelecionadas(
      filterUensBySelectedDiretorias(
        nextUens,
        diretoriasSelecionadas,
        uensCatalogo
      )
    );
  };

  const handlePullFromProfile = () => {
    const nextDirs = usuario?.diretoriaNome
      ? sanitizeStringTagList([
          ...diretoriasSelecionadas,
          usuario.diretoriaNome,
        ])
      : diretoriasSelecionadas;

    setDiretoriasSelecionadas(nextDirs);

    if (usuario?.uenNome) {
      setUensSelecionadas((prev) =>
        filterUensBySelectedDiretorias(
          [...prev, usuario.uenNome],
          nextDirs,
          uensCatalogo
        )
      );
    }
  };

  const handleSelectFotoFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const mime = String(file.type || "").toLowerCase();
    if (!AVATAR_ALLOWED_MIME_TYPES.includes(mime)) {
      toast.error("Formato não suportado", {
        description: "Selecione uma imagem em formato PNG, JPEG ou WebP.",
      });
      return;
    }

    if (file.size > AVATAR_MAX_SOURCE_BYTES) {
      toast.error("Arquivo muito grande", {
        description: "Escolha uma imagem de até 15 MB para recortar.",
      });
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setCropTarget({
      src: objectUrl,
      name: file.name || "alter-ego",
    });
  };

  const handleConfirmCropFoto = async (croppedBlob) => {
    if (!membro?.uid) return;
    setUploadingFoto(true);
    try {
      const ext = croppedBlob.type === "image/png" ? "png" : "webp";
      const formData = new FormData();
      formData.append("foto", croppedBlob, `alter-ego.${ext}`);
      formData.append("targetUid", membro.uid);

      const response = await apiFetch(
        "/api/gerencia/meu-time/alter-ego-foto",
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.success) {
        toast.error("Erro ao enviar foto", {
          description:
            data?.error || "Não foi possível salvar a foto do Alter Ego.",
        });
        return;
      }

      setAlterEgoFotoUrl(data.fotoUrl || "");
      setAlterEgoAtivo(true);
      setCropTarget(null);
      toast.success("Foto do Alter Ego salva");
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível enviar a foto neste momento.",
      });
    } finally {
      setUploadingFoto(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!membro) return;
    const cleanDirs = sanitizeStringTagList(diretoriasSelecionadas);
    const cleanUens = filterUensBySelectedDiretorias(
      uensSelecionadas,
      cleanDirs,
      uensCatalogo
    );

    const sanitizedAlterEgo = sanitizeAlterEgo({
      ativo: alterEgoAtivo,
      nome: alterEgoNome,
      cargo: alterEgoCargo,
      fotoUrl: alterEgoFotoUrl,
      overall: alterEgoOverall,
      habilidade: alterEgoHabilidade,
    });

    onApply?.(membro.uid, {
      nivelId: nivelId || null,
      superiorUid: superiorUid || null,
      diretorias: cleanDirs,
      uens: cleanUens,
      alterEgo: sanitizedAlterEgo,
    });
    onOpenChange?.(false);
  };

  const previewName = alterEgoNome.trim() || usuario?.nome || "Alter Ego";
  const previewCargo =
    alterEgoCargo.trim() || usuario?.cargo || "Classe ShowTime";
  const previewPhoto = alterEgoFotoUrl.trim() || usuario?.avatarUrl || "";
  const previewOverallNum =
    alterEgoOverall &&
    Number.isInteger(Number(alterEgoOverall)) &&
    Number(alterEgoOverall) >= 1 &&
    Number(alterEgoOverall) <= 99
      ? Number(alterEgoOverall)
      : 99;
  const previewNivelIdx = niveis.findIndex((n) => n.id === nivelId);
  const previewNivelNome =
    previewNivelIdx >= 0 ? niveis[previewNivelIdx]?.nome : undefined;
  const previewNivelRank = previewNivelIdx >= 0 ? previewNivelIdx + 1 : 1;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent onClose={() => onOpenChange?.(false)}>
          {membro && (
            <div className="space-y-5">
              <SheetHeader>
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Configuração do Card
                </div>
                <SheetTitle>Configurar Colaborador no Time</SheetTitle>
                <SheetDescription>
                  Ajuste nível, reporte, Diretorias/UENs e personalize o Alter Ego exibido no modo ShowTime.
                </SheetDescription>
              </SheetHeader>

              {/* Resumo do Colaborador + Apoio do Cadastro */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {usuario?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={usuario.avatarUrl}
                        alt={usuario.nome}
                        className="h-10 w-10 shrink-0 rounded-full object-cover border border-zinc-200 dark:border-zinc-700"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {getUserInitials(usuario?.nome)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                        {usuario?.nome || "Colaborador"}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {usuario?.cargo || "Cargo não informado"}
                      </p>
                    </div>
                  </div>

                  {activeTab === "corp" &&
                    (usuario?.diretoriaNome || usuario?.uenNome) && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handlePullFromProfile}
                        className="h-8 px-2.5 text-[11px] shrink-0"
                        title="Adicionar diretoria e UEN do cadastro base deste usuário"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Puxar do cadastro
                      </Button>
                    )}
                </div>

                {(usuario?.diretoriaNome || usuario?.uenNome) && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-zinc-200/70 pt-2 text-[11px] text-zinc-500 dark:border-zinc-800/70 dark:text-zinc-400">
                    <span>Cadastro base (apoio):</span>
                    {usuario.diretoriaNome && (
                      <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 font-medium text-zinc-700 border border-zinc-200 dark:bg-zinc-950 dark:text-zinc-300 dark:border-zinc-800">
                        <Building2 className="h-3 w-3 opacity-70" />
                        {usuario.diretoriaNome}
                      </span>
                    )}
                    {usuario.uenNome && (
                      <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 font-medium text-zinc-700 border border-zinc-200 dark:bg-zinc-950 dark:text-zinc-300 dark:border-zinc-800">
                        <GitBranch className="h-3 w-3 opacity-70" />
                        {usuario.uenNome}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Abas Corporativo / Alter Ego */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900/60">
                <button
                  type="button"
                  onClick={() => setActiveTab("corp")}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                    activeTab === "corp"
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  Corporativo
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("alter-ego")}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                    activeTab === "alter-ego"
                      ? "bg-gradient-to-r from-amber-500/20 via-fuchsia-500/20 to-cyan-500/20 text-zinc-950 shadow-xs border border-amber-500/30 dark:text-amber-200"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  )}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  Alter Ego (ShowTime)
                </button>
              </div>

              <form
                id="membro-config-form"
                onSubmit={handleSubmit}
                className="space-y-5"
              >
                {activeTab === "corp" ? (
                  <>
                    {/* Nível e Superior */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Nível de Cargo</Label>
                        <SearchableSelect
                          value={nivelId}
                          onValueChange={(val) => setNivelId(val || "")}
                          options={nivelOptions}
                          placeholder="Sem nível definido"
                          searchPlaceholder="Buscar nível..."
                          emptyMessage="Nenhum nível cadastrado."
                          clearOptionLabel="Sem nível definido"
                          clearOptionValue=""
                          allowClear
                          icon={Layers}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Reporta a (opcional)</Label>
                        <SearchableSelect
                          value={superiorUid}
                          onValueChange={(val) => setSuperiorUid(val || "")}
                          options={superiorOptions}
                          placeholder="Sem superior direto"
                          searchPlaceholder="Buscar superior..."
                          emptyMessage="Nenhum superior disponível."
                          clearOptionLabel="Sem superior direto"
                          clearOptionValue=""
                          allowClear
                          icon={Link2}
                        />
                      </div>
                    </div>

                    {/* 1. Seleção de Diretorias */}
                    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                          <Label className="text-sm font-semibold">
                            1. Diretorias no Time ({diretoriasSelecionadas.length})
                          </Label>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Escolha uma ou mais diretorias. Apenas as UENs vinculadas às diretorias marcadas ficarão disponíveis abaixo.
                        </p>
                      </div>

                      {diretoriasCatalogo.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                          Nenhuma diretoria cadastrada no sistema.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {diretoriasCatalogo.map((dir) => {
                            const active = diretoriasSelecionadas.some(
                              (item) =>
                                item.toLowerCase() === dir.nome.toLowerCase()
                            );
                            return (
                              <button
                                key={dir.id}
                                type="button"
                                onClick={() => handleToggleDiretoria(dir.nome)}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                                  active
                                    ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                                    : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                                )}
                              >
                                {active && <Check className="h-3 w-3" />}
                                {dir.nome}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 2. Seleção de UENs filtrada exclusivamente pelas Diretorias selecionadas */}
                    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <GitBranch className="h-4 w-4 text-zinc-600 dark:text-zinc-400" />
                          <Label className="text-sm font-semibold">
                            2. UENs das Diretorias Selecionadas (
                            {uensSelecionadas.length})
                          </Label>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Somente UENs pertencentes às diretorias selecionadas acima podem ser atribuídas.
                        </p>
                      </div>

                      {uensSelecionadas.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {uensSelecionadas.map((uenNome) => (
                            <span
                              key={uenNome}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200"
                            >
                              <GitBranch className="h-3 w-3 opacity-80" />
                              {uenNome}
                              <button
                                type="button"
                                onClick={() =>
                                  setUensSelecionadas((prev) =>
                                    prev.filter(
                                      (item) =>
                                        item.toLowerCase() !==
                                        uenNome.toLowerCase()
                                    )
                                  )
                                }
                                className="rounded hover:opacity-70 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {diretoriasSelecionadas.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-zinc-300 bg-white/70 p-4 text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-400">
                          Selecione ao menos uma diretoria acima para visualizar e selecionar as UENs disponíveis.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="relative">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                            <Input
                              type="search"
                              placeholder="Filtrar UENs das diretorias selecionadas..."
                              value={uenSearch}
                              onChange={(e) => setUenSearch(e.target.value)}
                              className="h-8 pl-8 text-xs bg-white dark:bg-zinc-950"
                            />
                          </div>

                          <div className="max-h-52 overflow-y-auto space-y-3 rounded-lg border border-zinc-200/80 bg-white p-3 dark:border-zinc-800/80 dark:bg-zinc-950">
                            {uensPorDiretoriaSelecionada.map((group) => (
                              <div
                                key={group.diretoriaNome}
                                className="space-y-1.5"
                              >
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                  <Building2 className="h-3 w-3" />
                                  <span>{group.diretoriaNome}</span>
                                </div>

                                {group.uens.length === 0 ? (
                                  <p className="text-[11px] italic text-zinc-400 dark:text-zinc-500 pl-1">
                                    Nenhuma UEN cadastrada para esta diretoria.
                                  </p>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {group.uens.map((uen) => {
                                      const active = uensSelecionadas.some(
                                        (item) =>
                                          item.toLowerCase() ===
                                          uen.nome.toLowerCase()
                                      );
                                      return (
                                        <button
                                          key={uen.id}
                                          type="button"
                                          onClick={() => handleToggleUen(uen)}
                                          className={cn(
                                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                                            active
                                              ? "border-emerald-600/50 bg-emerald-500/15 text-emerald-800 dark:border-emerald-400/50 dark:text-emerald-200"
                                              : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                                          )}
                                        >
                                          {active && (
                                            <Check className="h-3 w-3" />
                                          )}
                                          <span>{uen.nome}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* ABA ALTER EGO (SHOWTIME TCG) */
                  <div className="space-y-4">
                    {/* Switch Ativar ShowTime */}
                    <button
                      type="button"
                      onClick={() => setAlterEgoAtivo((prev) => !prev)}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                        alterEgoAtivo
                          ? "border-amber-500/50 bg-gradient-to-r from-amber-500/10 via-fuchsia-500/10 to-cyan-500/10"
                          : "border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-900/40"
                      )}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-950 dark:text-zinc-50">
                          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                          <span>Ativar Alter Ego no botão ShowTime</span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Quando o usuário ativar o botão ShowTime no organograma, este card exibirá a foto, o nome e o brilho TCG abaixo.
                        </p>
                      </div>

                      <div
                        className={cn(
                          "flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                          alterEgoAtivo
                            ? "bg-amber-500 justify-end"
                            : "bg-zinc-300 dark:bg-zinc-700 justify-start"
                        )}
                      >
                        <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                      </div>
                    </button>

                    {/* Preview ao vivo estilo eFootball ShowTime TCG */}
                    <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-zinc-950 p-4 dark:border-zinc-800">
                      <span className="mb-3 text-[10px] font-bold uppercase tracking-widest text-amber-300/80">
                        Prévia do Card Vertical ShowTime TCG
                      </span>
                      <TimeMemberTcgCard
                        isShowTime
                        compact
                        member={{
                          uid: membro.uid,
                          nome: usuario?.nome || previewName,
                          cargo: usuario?.cargo || previewCargo,
                          avatarUrl: usuario?.avatarUrl || "",
                          diretorias: diretoriasSelecionadas,
                          uens: uensSelecionadas,
                          nivelNome: previewNivelNome,
                          nivelRank: previewNivelRank,
                          alterEgo: {
                            ativo: true,
                            nome: previewName,
                            cargo: previewCargo,
                            fotoUrl: previewPhoto,
                            overall: previewOverallNum,
                            habilidade:
                              alterEgoHabilidade.trim() ||
                              "Habilidade ShowTime",
                          },
                        }}
                      />
                      {!alterEgoAtivo && (
                        <p className="mt-2.5 text-center text-[10px] text-zinc-400">
                          Ative a opção acima para aplicar o Alter Ego no botão ShowTime.
                        </p>
                      )}
                    </div>

                    {/* Foto do Alter Ego (Upload com Crop + URL) */}
                    <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/40">
                      <Label className="text-xs font-semibold">
                        Foto do Alter Ego
                      </Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleSelectFotoFile}
                          className="hidden"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={uploadingFoto}
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8 text-xs"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Enviar e recortar foto
                        </Button>
                        {alterEgoFotoUrl && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setAlterEgoFotoUrl("")}
                            className="h-8 text-xs text-red-600 hover:text-red-700 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remover foto
                          </Button>
                        )}
                      </div>

                      <Input
                        type="url"
                        placeholder="Ou cole a URL da foto do Alter Ego (https://...)"
                        value={alterEgoFotoUrl}
                        onChange={(e) => {
                          setAlterEgoFotoUrl(e.target.value);
                          if (e.target.value.trim()) setAlterEgoAtivo(true);
                        }}
                        className="h-8 text-xs bg-white dark:bg-zinc-950"
                      />
                    </div>

                    {/* Campos de Nome, Cargo/Classe, Overall e Habilidade */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1.5">
                        <Label htmlFor="alter-ego-nome" className="text-xs">
                          Nome no Card (Alter Ego)
                        </Label>
                        <Input
                          id="alter-ego-nome"
                          type="text"
                          maxLength={80}
                          placeholder="Ex.: O Estrategista, Xandão..."
                          value={alterEgoNome}
                          onChange={(e) => {
                            setAlterEgoNome(e.target.value);
                            if (e.target.value.trim()) setAlterEgoAtivo(true);
                          }}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="alter-ego-ovr" className="text-xs">
                          Overall (1-99)
                        </Label>
                        <Input
                          id="alter-ego-ovr"
                          type="number"
                          min={1}
                          max={99}
                          placeholder="99"
                          value={alterEgoOverall}
                          onChange={(e) => setAlterEgoOverall(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="alter-ego-cargo" className="text-xs">
                          Classe / Cargo no ShowTime
                        </Label>
                        <Input
                          id="alter-ego-cargo"
                          type="text"
                          maxLength={80}
                          placeholder="Ex.: Maestro Tático, Mago do Código..."
                          value={alterEgoCargo}
                          onChange={(e) => {
                            setAlterEgoCargo(e.target.value);
                            if (e.target.value.trim()) setAlterEgoAtivo(true);
                          }}
                          className="h-9 text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="alter-ego-hab" className="text-xs">
                          Habilidade Especial (ShowTime)
                        </Label>
                        <Input
                          id="alter-ego-hab"
                          type="text"
                          maxLength={80}
                          placeholder="Ex.: Visão de Jogo, Passe Cirúrgico..."
                          value={alterEgoHabilidade}
                          onChange={(e) => {
                            setAlterEgoHabilidade(e.target.value);
                            if (e.target.value.trim()) setAlterEgoAtivo(true);
                          }}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange?.(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form="membro-config-form">
              Aplicar Configurações
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AvatarCropDialog
        open={Boolean(cropTarget)}
        imageSrc={cropTarget?.src || ""}
        fileName={cropTarget?.name || "alter-ego"}
        saving={uploadingFoto}
        onClose={() => {
          if (!uploadingFoto) setCropTarget(null);
        }}
        onConfirm={handleConfirmCropFoto}
      />
    </>
  );
}
