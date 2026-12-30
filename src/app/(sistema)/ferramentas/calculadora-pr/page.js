import React from "react";
import { CalculadoraPrView } from "@/components/ferramentas/calculadora-pr/calculadora-pr-view";

export const metadata = {
  title: "Calculadora PR | AESIR",
  description:
    "Calculadora de Pronta Resposta integrada aos valores e franquias configurados no sistema.",
};

export default function FerramentasCalculadoraPrPage() {
  return <CalculadoraPrView />;
}
