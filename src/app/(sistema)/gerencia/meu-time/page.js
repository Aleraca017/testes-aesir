import React from "react";
import { MeuTimeView } from "@/components/gerencia/meu-time/meu-time-view";

export const metadata = {
  title: "Meu Time | AESIR",
  description:
    "Organize organogramas de colaboradores internos por nível de cargo e hierarquia de reporte.",
};

export default function GerenciaMeuTimePage() {
  return <MeuTimeView />;
}
