"use client";

import React, { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { collectAllLeafIds } from "./grupos-acesso-route-utils";
import { GrupoAcessoRoutesPicker } from "./grupo-acesso-routes-picker";
import { GrupoAcessoMembersPicker } from "./grupo-acesso-members-picker";

export function GrupoAcessoSheet({
  open,
  onOpenChange,
  sheetSessionKey,
  sheetMode,
  selectedGrupo,
  activeTab,
  onChangeActiveTab,
  isClienteScope,
  tiposInternos = [],
  // Campos do formulário
  nome,
  onChangeNome,
  descricao,
  onChangeDescricao,
  diretoria,
  onChangeDiretoria,
  opcoesDiretorias = [],
  tipoInterno,
  onChangeTipoInterno,
  // Rotas
  dirAccess,
  menuSectionsPorDiretoria = [],
  permissoes = [],
  onToggleRota,
  onToggleBatchRoutes,
  onApplyCopiedRoutes,
  outrosGrupos = [],
  grupoPermDiretoriaFilter,
  onChangeDiretoriaFilter,
  // Usuários
  usuariosDisponiveis = [],
  membros = [],
  membrosClienteSelectOptions = [],
  onToggleMembro,
  onToggleBatchMembers,
  onClearAllMembers,
  // Diff e submit
  initialSnapshot,
  submitting,
  onSubmit,
}) {
  const [nomeError, setNomeError] = useState(false);
  const nomeInputRef = useRef(null);

  const allVisibleLeafIds = useMemo(
    () =>
      menuSectionsPorDiretoria.flatMap((sec) => collectAllLeafIds(sec.items)),
    [menuSectionsPorDiretoria]
  );

  const visibleLeafSet = useMemo(
    () => new Set(allVisibleLeafIds),
    [allVisibleLeafIds]
  );

  const visibleSelectedLeafCount = useMemo(
    () => permissoes.filter((id) => visibleLeafSet.has(id)).length,
    [permissoes, visibleLeafSet]
  );

  const transferCount = useMemo(() => {
    if (!Array.isArray(membros) || membros.length === 0) return 0;
    const currentId = sheetMode === "edit" ? selectedGrupo?.id : null;
    const membrosSet = new Set(membros);
    return usuariosDisponiveis.filter(
      (u) =>
        membrosSet.has(u.uid) && u.grupoAcessoId && u.grupoAcessoId !== currentId
    ).length;
  }, [membros, usuariosDisponiveis, sheetMode, selectedGrupo]);

  const diffStats = useMemo(() => {
    if (sheetMode !== "edit" || !initialSnapshot) {
      return {
        routesAdded: 0,
        routesRemoved: 0,
        membersAdded: 0,
        membersRemoved: 0,
        hasChanges: false,
      };
    }

    const initLeafPerms = new Set(
      (initialSnapshot.permissoes || []).filter((id) => visibleLeafSet.has(id))
    );
    const currLeafPerms = new Set(
      permissoes.filter((id) => visibleLeafSet.has(id))
    );
    let routesAdded = 0;
    let routesRemoved = 0;
    for (const id of currLeafPerms) {
      if (!initLeafPerms.has(id)) routesAdded += 1;
    }
    for (const id of initLeafPerms) {
      if (!currLeafPerms.has(id)) routesRemoved += 1;
    }

    const initMembers = new Set(initialSnapshot.membros || []);
    const currMembers = new Set(membros || []);
    let membersAdded = 0;
    let membersRemoved = 0;
    for (const uid of currMembers) {
      if (!initMembers.has(uid)) membersAdded += 1;
    }
    for (const uid of initMembers) {
      if (!currMembers.has(uid)) membersRemoved += 1;
    }

    return {
      routesAdded,
      routesRemoved,
      membersAdded,
      membersRemoved,
      hasChanges:
        routesAdded > 0 ||
        routesRemoved > 0 ||
        membersAdded > 0 ||
        membersRemoved > 0,
    };
  }, [sheetMode, initialSnapshot, permissoes, membros, visibleLeafSet]);

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!nome.trim()) {
      setNomeError(true);
      onChangeActiveTab("dados");
      toast.error("Nome obrigatório", {
        description: "Informe um nome para o grupo de acesso antes de salvar.",
      });
      setTimeout(() => {
        nomeInputRef.current?.focus();
      }, 40);
      return;
    }
    setNomeError(false);
    onSubmit(e);
  };

  const handleOpenChange = (nextOpen) => {
    if (!nextOpen) {
      setNomeError(false);
    }
    onOpenChange(nextOpen);
  };

  const tabs = [
    {
      id: "dados",
      label: "Dados Gerais",
      icon: SlidersHorizontal,
      hasAlert: nomeError,
      alertClass: "bg-rose-500",
    },
    {
      id: "rotas",
      label: "Rotas de Acesso",
      icon: KeyRound,
      badge: `${visibleSelectedLeafCount}/${allVisibleLeafIds.length}`,
    },
    {
      id: "membros",
      label: "Usuários Vinculados",
      icon: Users,
      badge: String(membros.length),
      hasAlert: transferCount > 0,
      alertClass: "bg-amber-500",
    },
  ];

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        onClose={() => handleOpenChange(false)}
        className="lg:w-3/5 xl:w-[820px] p-0 sm:p-0 overflow-hidden justify-start"
      >
        {/* Header fixo + Abas */}
        <div className="shrink-0 border-b border-zinc-200/80 bg-white px-6 pt-6 dark:border-zinc-800/80 dark:bg-zinc-950">
          <div className="space-y-1.5 pr-12 pb-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              {sheetMode === "create" ? "Novo Grupo" : "Edição de Perfil"}
            </div>
            <SheetTitle>
              {sheetMode === "create"
                ? "Cadastrar Novo Grupo de Acesso"
                : `Editar Grupo: ${selectedGrupo?.nome || ""}`}
            </SheetTitle>
            <SheetDescription>
              {isClienteScope
                ? "Configure os dados gerais, os módulos do Portal do Cliente e as contas vinculadas."
                : "Configure os dados gerais, as rotas autorizadas por diretoria e os colaboradores vinculados."}
            </SheetDescription>
          </div>

          <div
            role="tablist"
            aria-label="Seções do grupo de acesso"
            className="flex items-center gap-1 sm:gap-5 overflow-x-auto"
          >
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onChangeActiveTab(tab.id)}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 whitespace-nowrap pb-3 px-1 text-xs sm:text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px",
                    isActive
                      ? "border-zinc-950 text-zinc-950 dark:border-zinc-100 dark:text-zinc-50"
                      : "border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
                  )}
                >
                  <TabIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                        isActive
                          ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      )}
                    >
                      {tab.badge}
                    </span>
                  )}
                  {tab.hasAlert && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 rounded-full shrink-0",
                        tab.alertClass
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Corpo com scroll independente */}
        <form
          id="grupo-sheet-form"
          noValidate
          onSubmit={handleFormSubmit}
          className="flex-1 min-h-0 overflow-y-auto px-6 py-5"
        >
          {activeTab === "dados" && (
            <div className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="grupo-nome">
                    Nome do Grupo <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    ref={nomeInputRef}
                    id="grupo-nome"
                    type="text"
                    placeholder="Ex.: Operação Inteligência, Coordenadores, Clientes Master..."
                    value={nome}
                    onChange={(e) => {
                      onChangeNome(e.target.value);
                      if (nomeError && e.target.value.trim()) {
                        setNomeError(false);
                      }
                    }}
                    className={cn(
                      nomeError &&
                        "border-rose-500 focus-visible:ring-rose-500/30"
                    )}
                  />
                  {nomeError && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      Informe um nome para identificar o grupo.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="grupo-descricao">Descrição</Label>
                  <Input
                    id="grupo-descricao"
                    type="text"
                    placeholder="Breve resumo da finalidade e público deste grupo..."
                    value={descricao}
                    onChange={(e) => onChangeDescricao(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="grupo-diretoria">Diretoria</Label>
                  <SearchableSelect
                    id="grupo-diretoria"
                    value={diretoria}
                    onValueChange={(val) => onChangeDiretoria(val || "")}
                    options={opcoesDiretorias}
                    placeholder="Selecione a diretoria..."
                    searchPlaceholder="Buscar diretoria..."
                    emptyMessage="Nenhuma diretoria cadastrada."
                  />
                </div>
              </div>

              {!isClienteScope && (
                <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-semibold">
                      Tipo Interno
                    </Label>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Defina o nível de operação interno dentro deste perfil.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {tiposInternos.map((sub) => {
                      const active = tipoInterno === sub.valor;
                      const Icone = sub.icone;
                      return (
                        <button
                          key={sub.valor}
                          type="button"
                          onClick={() => onChangeTipoInterno(sub.valor)}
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
                </div>
              )}

              {/* Atalhos para as demais abas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onChangeActiveTab("rotas")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <KeyRound className="h-4 w-4 text-zinc-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Rotas de Acesso
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {visibleSelectedLeafCount} de {allVisibleLeafIds.length}{" "}
                        selecionada(s)
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                    Configurar →
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeActiveTab("membros")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Users className="h-4 w-4 text-zinc-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Usuários Vinculados
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {membros.length}{" "}
                        {membros.length === 1 ? "usuário" : "usuários"}
                        {transferCount > 0
                          ? ` • ${transferCount} transf.`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                    Gerenciar →
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "rotas" && (
            <GrupoAcessoRoutesPicker
              key={`routes-${sheetSessionKey}`}
              isClienteScope={isClienteScope}
              dirAccess={dirAccess}
              menuSectionsPorDiretoria={menuSectionsPorDiretoria}
              permissoes={permissoes}
              onToggleRota={onToggleRota}
              onToggleBatch={onToggleBatchRoutes}
              onApplyCopiedRoutes={onApplyCopiedRoutes}
              outrosGrupos={outrosGrupos}
              grupoPermDiretoriaFilter={grupoPermDiretoriaFilter}
              onChangeDiretoriaFilter={onChangeDiretoriaFilter}
            />
          )}

          {activeTab === "membros" && (
            <GrupoAcessoMembersPicker
              key={`members-${sheetSessionKey}`}
              isClienteScope={isClienteScope}
              usuariosDisponiveis={usuariosDisponiveis}
              membros={membros}
              currentGrupoId={sheetMode === "edit" ? selectedGrupo?.id : null}
              membrosClienteSelectOptions={membrosClienteSelectOptions}
              onToggleMembro={onToggleMembro}
              onToggleBatchMembers={onToggleBatchMembers}
              onClearAllMembers={onClearAllMembers}
            />
          )}
        </form>

        {/* Footer fixo com resumo e diff */}
        <div className="shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-200/80 bg-zinc-50/80 px-6 py-4 dark:border-zinc-800/80 dark:bg-zinc-900/50">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              {visibleSelectedLeafCount} rota(s) &bull; {membros.length}{" "}
              usuário(s)
            </span>

            {diffStats.hasChanges && (
              <>
                {(diffStats.routesAdded > 0 || diffStats.routesRemoved > 0) && (
                  <span className="rounded-md border border-zinc-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                    rotas:{" "}
                    {diffStats.routesAdded > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{diffStats.routesAdded}
                      </span>
                    )}
                    {diffStats.routesAdded > 0 && diffStats.routesRemoved > 0 && (
                      <span className="text-zinc-400">/</span>
                    )}
                    {diffStats.routesRemoved > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        -{diffStats.routesRemoved}
                      </span>
                    )}
                  </span>
                )}

                {(diffStats.membersAdded > 0 ||
                  diffStats.membersRemoved > 0) && (
                  <span className="rounded-md border border-zinc-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                    usuários:{" "}
                    {diffStats.membersAdded > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{diffStats.membersAdded}
                      </span>
                    )}
                    {diffStats.membersAdded > 0 &&
                      diffStats.membersRemoved > 0 && (
                        <span className="text-zinc-400">/</span>
                      )}
                    {diffStats.membersRemoved > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        -{diffStats.membersRemoved}
                      </span>
                    )}
                  </span>
                )}
              </>
            )}

            {transferCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                <ArrowRightLeft className="h-2.5 w-2.5" />
                {transferCount} transferência(s)
              </span>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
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
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
