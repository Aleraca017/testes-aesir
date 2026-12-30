"use client";

import React, { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Camera,
  Check,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAvatarInitials, validateAvatarSourceFile } from "@/lib/conta";
import { cn } from "@/lib/utils";

export function AvatarUploadBox({
  avatarUrl = "",
  name = "",
  fallbackInitials = "AE",
  disabled = false,
  removing = false,
  hasAvatarText = "Trocar ou remover a foto atual",
  emptyAvatarText = "Nenhuma foto definida",
  helperText = "Formatos aceitos: PNG, JPEG ou WebP (até 15 MB). Você poderá ajustar o recorte antes de salvar.",
  onSelectFile,
  onRemove,
  className,
}) {
  const fileInputRef = useRef(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [prevAvatarUrl, setPrevAvatarUrl] = useState(avatarUrl);
  if (prevAvatarUrl !== avatarUrl) {
    setPrevAvatarUrl(avatarUrl);
    if (!avatarUrl) {
      setConfirmRemove(false);
    }
  }

  const processFile = (file) => {
    if (!file || disabled) return;
    const validation = validateAvatarSourceFile(file);
    if (!validation.valid) {
      toast.error(validation.title, {
        description: validation.description,
      });
      return;
    }

    setConfirmRemove(false);
    onSelectFile?.(file);
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleConfirmRemove = async () => {
    if (disabled || removing) return;
    const ok = await onRemove?.();
    if (ok !== false) {
      setConfirmRemove(false);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col sm:flex-row items-center gap-5 rounded-xl border border-dashed p-5 transition-colors",
        dragActive
          ? "border-zinc-900 bg-zinc-100/80 dark:border-zinc-200 dark:bg-zinc-800/60"
          : "border-zinc-200 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/50",
        className
      )}
    >
      {/* Prévia do Avatar */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={disabled}
        aria-label="Selecionar nova foto de avatar"
        className="group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-200/80 text-xl font-bold text-zinc-800 shadow-xs transition-all hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:border-zinc-500 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt={name || "Avatar do usuário"}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getAvatarInitials(name, fallbackInitials)}</span>
        )}

        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-disabled:hidden">
          <Camera className="h-4 w-4" />
          Editar
        </span>
      </button>

      {/* Ações e instruções */}
      <div className="flex-1 space-y-3 text-center sm:text-left">
        <div className="space-y-1">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {avatarUrl ? hasAvatarText : emptyAvatarText}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {helperText}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            {avatarUrl ? "Trocar foto" : "Enviar foto"}
          </Button>

          {avatarUrl && !confirmRemove && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setConfirmRemove(true)}
            >
              <Trash2 className="h-3.5 w-3.5 text-red-500" />
              Remover foto
            </Button>
          )}

          {avatarUrl && confirmRemove && (
            <div className="inline-flex items-center gap-1.5">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={removing}
                onClick={handleConfirmRemove}
              >
                {removing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Removendo...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Confirmar remoção
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={removing}
                onClick={() => setConfirmRemove(false)}
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </Button>
            </div>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileInputChange}
        className="hidden"
      />
    </div>
  );
}
