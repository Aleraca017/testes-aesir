"use client";

import React from "react";
import { Toaster as Sonner } from "sonner";
import { useTheme } from "@/components/theme-provider";

const Toaster = ({ ...props }) => {
  const { theme = "dark" } = useTheme();
  const invertedTheme = theme === "dark" ? "light" : "dark";

  return (
    <Sonner
      theme={invertedTheme}
      position="top-center"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-zinc-900 group-[.toaster]:text-zinc-50 group-[.toaster]:border-zinc-800 dark:group-[.toaster]:bg-zinc-50 dark:group-[.toaster]:text-zinc-950 dark:group-[.toaster]:border-zinc-200 group-[.toaster]:shadow-xl group-[.toaster]:rounded-xl",
          title:
            "group-[.toast]:font-semibold group-[.toast]:text-sm",
          description:
            "group-[.toast]:text-zinc-300 dark:group-[.toast]:text-zinc-600 group-[.toast]:text-xs",
          actionButton:
            "group-[.toast]:bg-zinc-50 group-[.toast]:text-zinc-900 dark:group-[.toast]:bg-zinc-900 dark:group-[.toast]:text-zinc-50 font-medium",
          cancelButton:
            "group-[.toast]:bg-zinc-800 group-[.toast]:text-zinc-300 dark:group-[.toast]:bg-zinc-200 dark:group-[.toast]:text-zinc-700",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };

