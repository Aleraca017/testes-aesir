"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";

export function Sheet({ open, onOpenChange, closeOnEscape = true, children }) {
  useEscapeToClose(Boolean(open), () => onOpenChange?.(false), {
    enabled: closeOnEscape,
  });

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => onOpenChange?.(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          {children}
        </div>
      )}
    </AnimatePresence>
  );
}

export function SheetContent({ className, children, onClose, side = "right", ...props }) {
  const offScreen = side === "left" ? "-100%" : "100%";

  return (
    <motion.div
      initial={{ x: offScreen }}
      animate={{ x: 0 }}
      exit={{ x: offScreen }}
      transition={{ type: "spring", damping: 28, stiffness: 260 }}
      role="dialog"
      aria-modal="true"
      className={cn(
        "fixed inset-y-0 z-50 flex h-full w-full lg:w-1/2 flex-col justify-between border-zinc-200 bg-white p-6 sm:p-8 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 overflow-y-auto",
        side === "left" ? "left-0 border-r" : "right-0 border-l",
        className
      )}
      {...props}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className="absolute top-6 right-6 flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {children}
    </motion.div>
  );
}

export function SheetHeader({ className, ...props }) {
  return (
    <div
      className={cn(
        "flex flex-col space-y-1.5 border-b border-zinc-200/80 pb-5 pr-12 dark:border-zinc-800/80",
        className
      )}
      {...props}
    />
  );
}

export function SheetTitle({ className, ...props }) {
  return (
    <h2
      className={cn(
        "text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50",
        className
      )}
      {...props}
    />
  );
}

export function SheetDescription({ className, ...props }) {
  return (
    <p
      className={cn("text-sm text-zinc-500 dark:text-zinc-400", className)}
      {...props}
    />
  );
}

export function SheetFooter({ className, ...props }) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 border-t border-zinc-200/80 pt-5 mt-6 dark:border-zinc-800/80",
        className
      )}
      {...props}
    />
  );
}

