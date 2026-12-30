import React from "react";
import { MontaMapasView } from "@/components/ferramentas/monta-mapas/monta-mapas-view";

export const metadata = {
  title: "Monta Mapas | AESIR",
  description:
    "Construtor interativo de mapas Leaflet com importação de planilhas de rastreadores, pins, rotas, mapa de calor e exportação em PNG.",
};

export default function FerramentasMontaMapasPage() {
  return <MontaMapasView />;
}
