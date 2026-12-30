import React from "react";
import { TimeOrganogramaView } from "@/components/time/time-organograma-view";

export const metadata = {
  title: "Meu Time | AESIR",
  description:
    "Visualize o organograma hierárquico e as linhas de reporte dos colaboradores internos.",
};

export default function TimePage() {
  return <TimeOrganogramaView />;
}
