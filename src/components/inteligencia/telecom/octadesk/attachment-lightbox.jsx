"use client";

import React, { useEffect, useId, useRef } from "react";
import { Download, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isSafeHttpUrl } from "./octadesk-utils";

/**
 * Lightbox nativo para pré-visualização de imagens enviadas/recebidas no Octadesk.
 * Usa <dialog closedby="any"> + showModal() com fallback de light-dismiss para navegadores sem closedBy.
 */
export function AttachmentLightbox({ attachment, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const safeUrl = attachment && isSafeHttpUrl(attachment.url) ? attachment.url : "";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (attachment && safeUrl) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [attachment, safeUrl]);

  // Fallback para navegadores sem suporte nativo a <dialog closedby="any"> (ex.: Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return undefined;
    }

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const handleNativeClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = "";
    }
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleNativeClose}
      className="m-auto w-[min(94vw,960px)] max-h-[90vh] overflow-hidden rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-950 shadow-2xl open:flex open:flex-col backdrop:bg-black/75 backdrop:backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
    >
      <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <h1
          id={titleId}
          className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100"
        >
          {attachment?.name || "Pré-visualização de anexo"}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          {safeUrl && (
            <>
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <ExternalLink className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                Abrir
              </a>
              <a
                href={safeUrl}
                download={attachment?.name || "anexo"}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                Baixar
              </a>
            </>
          )}
          <form method="dialog">
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
              aria-label="Fechar pré-visualização"
              autoFocus
            >
              <X className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-auto bg-zinc-100/80 p-4 dark:bg-black/80">
        {safeUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={safeUrl}
            alt={attachment?.name || "Anexo da conversa"}
            className="max-h-[75vh] max-w-full rounded-lg object-contain shadow-md"
          />
        )}
      </div>
    </dialog>
  );
}
