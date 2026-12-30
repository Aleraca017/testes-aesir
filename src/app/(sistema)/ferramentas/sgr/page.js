import React from "react";
import { SgrView } from "@/components/ferramentas/sgr/sgr-view";

export const metadata = {
  title: "SGR | AESIR",
  description:
    "Mapa tático SGR com visualização de agentes de campo, torres de telecomunicações e cálculo de rotas entre pontos.",
};

export default function FerramentasSgrPage() {
  return <SgrView />;
}
