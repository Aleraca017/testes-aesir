"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GitBranch,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AvatarCropDialog } from "@/components/conta/avatar-crop-dialog";
import { AvatarUploadBox } from "@/components/conta/avatar-upload-box";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  PASSWORD_MAX_LENGTH,
  evaluatePasswordPolicy,
  notifySidebarAvatarUpdated,
} from "@/lib/conta";
import { ajudaLocalizacao, obterLocalizacao } from "@/lib/geolocalizacao";
import { cn } from "@/lib/utils";

function formatDateBr(isoString, includeTime = false) {
  if (!isoString) return "Não informado";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Não informado";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    ...(includeTime ? { timeStyle: "short" } : {}),
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export function MinhaContaView({ initialAccount }) {
  const router = useRouter();
  const { apiFetch, updateToken } = useApiAuth();

  const [account, setAccount] = useState(initialAccount);
  const [prevInitialAccount, setPrevInitialAccount] = useState(initialAccount);
  if (prevInitialAccount !== initialAccount) {
    setPrevInitialAccount(initialAccount);
    setAccount(initialAccount);
  }

  // Estado do upload & crop de avatar
  const [cropTarget, setCropTarget] = useState(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  // Estado de alteração de senha
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Revoga ObjectURL ativo ao desmontar o componente
  const activeObjectUrl = cropTarget?.src || null;
  useEffect(() => {
    return () => {
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [activeObjectUrl]);

  const passwordPolicy = useMemo(
    () => evaluatePasswordPolicy(newPassword),
    [newPassword]
  );

  const sameAsCurrent =
    Boolean(currentPassword) &&
    Boolean(newPassword) &&
    currentPassword === newPassword;

  const passwordsMatch =
    Boolean(confirmPassword) && newPassword === confirmPassword;

  const canSubmitPassword =
    Boolean(currentPassword) &&
    passwordPolicy.valid &&
    !sameAsCurrent &&
    passwordsMatch &&
    !savingPassword;

  const handleSelectAvatarFile = (file) => {
    const objectUrl = URL.createObjectURL(file);
    setCropTarget({
      src: objectUrl,
      name: file.name || "avatar",
    });
  };

  const handleCloseCrop = () => {
    if (savingAvatar) return;
    setCropTarget(null);
  };

  const handleConfirmCrop = async (croppedBlob) => {
    setSavingAvatar(true);
    try {
      const ext = croppedBlob.type === "image/png" ? "png" : "webp";
      const formData = new FormData();
      formData.append("avatar", croppedBlob, `avatar.${ext}`);

      const response = await apiFetch("/api/conta/avatar", {
        method: "POST",
        body: formData,
      });

      const data = await response.json().catch(() => null);

      if (response.status === 401) {
        toast.error("Sessão expirada", {
          description: "Faça login novamente para continuar.",
        });
        router.replace("/");
        return;
      }

      if (!response.ok || !data?.success) {
        toast.error("Erro ao salvar avatar", {
          description:
            data?.error || "Não foi possível enviar a foto para o servidor.",
        });
        return;
      }

      const nextUrl = data.avatarUrl || "";
      setAccount((prev) => (prev ? { ...prev, avatarUrl: nextUrl } : prev));
      notifySidebarAvatarUpdated(nextUrl);
      setCropTarget(null);
      router.refresh();

      toast.success("Avatar atualizado", {
        description: "Sua foto de perfil foi recortada e salva com sucesso.",
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível enviar o avatar neste momento.",
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (removingAvatar || savingAvatar) return false;
    setRemovingAvatar(true);
    try {
      const response = await apiFetch("/api/conta/avatar", {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);

      if (response.status === 401) {
        toast.error("Sessão expirada", {
          description: "Faça login novamente para continuar.",
        });
        router.replace("/");
        return false;
      }

      if (!response.ok || !data?.success) {
        toast.error("Erro ao remover avatar", {
          description:
            data?.error || "Não foi possível remover a foto do avatar.",
        });
        return false;
      }

      setAccount((prev) => (prev ? { ...prev, avatarUrl: "" } : prev));
      notifySidebarAvatarUpdated("");
      router.refresh();

      toast.success("Avatar removido", {
        description: "Sua foto de perfil foi removida.",
      });
      return true;
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível remover o avatar neste momento.",
      });
      return false;
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmitPassword) return;

    setSavingPassword(true);
    try {
      const localizacao = await obterLocalizacao();
      if (!localizacao.concedida) {
        toast.error("Localização obrigatória", {
          description: ajudaLocalizacao(localizacao.motivo),
          duration: 8000,
        });
        return;
      }

      const response = await apiFetch("/api/conta/senha", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          localizacao,
        }),
      });

      const data = await response.json().catch(() => null);

      if (response.status === 401 && data?.code !== "INVALID_CURRENT_PASSWORD") {
        toast.error("Sessão inválida ou expirada", {
          description:
            data?.error ||
            "Sua sessão não é mais válida. Faça login novamente.",
        });
        router.replace("/");
        return;
      }

      if (!response.ok || !data?.success) {
        toast.error(data?.title || "Não foi possível alterar a senha", {
          description:
            data?.error || "Verifique os dados informados e tente novamente.",
        });
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);

      if (data.senhaAtualizadaEm) {
        setAccount((prev) =>
          prev ? { ...prev, senhaAtualizadaEm: data.senhaAtualizadaEm } : prev
        );
      }

      if (data.requireRelogin) {
        toast.success("Senha alterada com sucesso", {
          description: "Faça login novamente utilizando a nova senha.",
        });
        router.replace("/");
        return;
      }

      if (data.apiToken) {
        updateToken(data.apiToken);
      }
      router.refresh();

      toast.success("Senha alterada com sucesso", {
        description:
          "Sua sessão atual foi mantida ativa e sessões antigas foram encerradas.",
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível comunicar com o servidor AESIR.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const strengthColors = [
    "bg-zinc-200 dark:bg-zinc-800",
    "bg-red-500",
    "bg-amber-500",
    "bg-blue-500",
    "bg-emerald-500",
  ];
  const activeBarCount =
    newPassword.length === 0
      ? 0
      : passwordPolicy.score <= 2
      ? 1
      : passwordPolicy.score === 3 || !passwordPolicy.valid
      ? 2
      : passwordPolicy.score === 4
      ? 3
      : 4;

  return (
    <div className="mx-auto max-w-5xl px-6 py-8 lg:py-10 space-y-8">
      {/* Cabeçalho */}
      <motion.div
        data-tour="conta-cabecalho"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200/80 pb-6 dark:border-zinc-800/80"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <User className="h-3.5 w-3.5" />
            <span>Configurações pessoais</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Minha Conta
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Gerencie sua foto de perfil e mantenha suas credenciais de acesso atualizadas.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          Sessão autenticada
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Coluna Esquerda: Avatar e Dados do Perfil */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="lg:col-span-7 space-y-6"
        >
          {/* Card do Avatar */}
          <Card data-tour="conta-avatar">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Camera className="h-4.5 w-4.5 text-zinc-500 dark:text-zinc-400" />
                Foto do Avatar
              </CardTitle>
              <CardDescription>
                Envie ou arraste uma imagem para recortar e atualizar seu avatar no sistema.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <AvatarUploadBox
                avatarUrl={account?.avatarUrl || ""}
                name={account?.nome || ""}
                disabled={savingAvatar || removingAvatar}
                removing={removingAvatar}
                hasAvatarText="Trocar ou remover sua foto atual"
                onSelectFile={handleSelectAvatarFile}
                onRemove={handleRemoveAvatar}
              />
            </CardContent>
          </Card>

          {/* Card de Identidade Corporativa */}
          <Card data-tour="conta-dados">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-zinc-500 dark:text-zinc-400" />
                Dados da Conta
              </CardTitle>
              <CardDescription>
                Informações cadastrais vinculadas ao seu acesso. Alterações cadastrais são gerenciadas pela administração.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <User className="h-3.5 w-3.5" />
                    Nome completo
                  </div>
                  <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {account?.nome || "Não informado"}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Mail className="h-3.5 w-3.5" />
                    E-mail corporativo
                  </div>
                  <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {account?.email || "Não informado"}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Briefcase className="h-3.5 w-3.5" />
                    Cargo / Função
                  </div>
                  <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {account?.cargo || "Colaborador"}
                  </p>
                </div>

                <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Shield className="h-3.5 w-3.5" />
                    Perfil de Acesso
                  </div>
                  <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {account?.role === "adm" ? "Administrador" : "Operador"}
                  </p>
                </div>

                {(account?.uenNome || account?.diretoriaNome) && (
                  <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <Building2 className="h-3.5 w-3.5" />
                      UEN / Diretoria
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {[account?.uenNome, account?.diretoriaNome]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  </div>
                )}

                {account?.grupoAcessoNome && (
                  <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/50">
                    <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <GitBranch className="h-3.5 w-3.5" />
                      Grupo de Acesso
                    </div>
                    <p className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {account.grupoAcessoNome}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200/70 pt-4 text-xs text-zinc-500 dark:border-zinc-800/70 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Conta criada em {formatDateBr(account?.criadoEm)}
                </span>
                {account?.ultimoLogin && (
                  <span>
                    Último acesso: {formatDateBr(account.ultimoLogin, true)}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Coluna Direita: Alteração de Senha */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          className="lg:col-span-5"
        >
          <Card data-tour="conta-senha" className="h-full">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <KeyRound className="h-4.5 w-4.5 text-zinc-500 dark:text-zinc-400" />
                Alterar Senha
              </CardTitle>
              <CardDescription>
                Exige sessão válida e confirmação da senha atual. Outras sessões ativas serão encerradas após a troca.
              </CardDescription>
              {account?.senhaAtualizadaEm && (
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-100/70 px-2 py-1 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                    <Clock className="h-3 w-3" />
                    Última alteração: {formatDateBr(account.senhaAtualizadaEm, true)}
                  </span>
                </div>
              )}
            </CardHeader>

            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                {/* Senha Atual */}
                <div className="space-y-2">
                  <Label htmlFor="conta-current-password">Senha atual</Label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <Input
                      id="conta-current-password"
                      type={showCurrentPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Digite sua senha atual"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      disabled={savingPassword}
                      className="pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((prev) => !prev)}
                      aria-label={
                        showCurrentPassword
                          ? "Ocultar senha atual"
                          : "Mostrar senha atual"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Nova Senha */}
                <div className="space-y-2">
                  <Label htmlFor="conta-new-password">Nova senha</Label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <Input
                      id="conta-new-password"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={PASSWORD_MAX_LENGTH}
                      placeholder="Crie uma nova senha forte"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={savingPassword}
                      className="pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={
                        showNewPassword
                          ? "Ocultar nova senha"
                          : "Mostrar nova senha"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {/* Barra de força */}
                  {newPassword.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={cn(
                              "h-1.5 rounded-full transition-colors",
                              activeBarCount >= step
                                ? strengthColors[activeBarCount]
                                : "bg-zinc-200 dark:bg-zinc-800"
                            )}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-500 dark:text-zinc-400">
                          Força da senha
                        </span>
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">
                          {passwordPolicy.strengthLabel}
                        </span>
                      </div>
                    </div>
                  )}

                  {sameAsCurrent && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      A nova senha deve ser diferente da senha atual.
                    </p>
                  )}

                  {/* Checklist de requisitos */}
                  <ul className="space-y-1 rounded-lg border border-zinc-200/80 bg-zinc-50/60 p-3 dark:border-zinc-800/80 dark:bg-zinc-950/40">
                    {passwordPolicy.rules.map((rule) => (
                      <li
                        key={rule.id}
                        className={cn(
                          "flex items-center gap-2 text-xs transition-colors",
                          rule.met
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-zinc-500 dark:text-zinc-400"
                        )}
                      >
                        <CheckCircle2
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            rule.met
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-zinc-300 dark:text-zinc-700"
                          )}
                        />
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Confirmar Nova Senha */}
                <div className="space-y-2">
                  <Label htmlFor="conta-confirm-password">
                    Confirmar nova senha
                  </Label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <Input
                      id="conta-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      maxLength={PASSWORD_MAX_LENGTH}
                      placeholder="Repita a nova senha"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={savingPassword}
                      className="pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Ocultar confirmação de senha"
                          : "Mostrar confirmação de senha"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {confirmPassword.length > 0 && !passwordsMatch && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                      As senhas informadas não conferem.
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!canSubmitPassword}
                >
                  {savingPassword ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Atualizando senha...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Alterar senha
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* Modal de Crop de Avatar */}
      <AvatarCropDialog
        key={cropTarget?.src || "empty"}
        open={Boolean(cropTarget)}
        imageSrc={cropTarget?.src || ""}
        fileName={cropTarget?.name || ""}
        saving={savingAvatar}
        onClose={handleCloseCrop}
        onConfirm={handleConfirmCrop}
      />
    </div>
  );
}
