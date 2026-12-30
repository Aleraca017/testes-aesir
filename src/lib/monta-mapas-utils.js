// Utilitários visuais, paletas e dados de exemplo do Monta Mapas

export const MAP_TILE_STYLES = {
  auto: {
    id: "auto",
    label: "Padrão",
    hint: "Alterna automaticamente conforme o tema claro/escuro",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap",
    maxNativeZoom: 19,
    maxZoom: 19,
    subdomains: ["a", "b", "c"],
  },
  osm: {
    id: "osm",
    label: "Ruas",
    hint: "Mapa viário padrão OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap",
    maxNativeZoom: 19,
    maxZoom: 19,
    subdomains: ["a", "b", "c"],
  },
  satellite: {
    id: "satellite",
    label: "Satélite",
    hint: "Imagens aéreas e de satélite Esri",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles © Esri",
    maxNativeZoom: 18,
    maxZoom: 19,
    subdomains: [],
  },
};

export const MAP_STYLE_LIST = Object.values(MAP_TILE_STYLES);

export const COLOR_PRESETS = [
  { hex: "#2563eb", name: "Azul" },
  { hex: "#10b981", name: "Esmeralda" },
  { hex: "#f59e0b", name: "Âmbar" },
  { hex: "#ef4444", name: "Vermelho" },
  { hex: "#8b5cf6", name: "Violeta" },
  { hex: "#06b6d4", name: "Ciano" },
  { hex: "#f97316", name: "Laranja" },
  { hex: "#ec4899", name: "Rosa" },
  { hex: "#18181b", name: "Grafite" },
];

export const PIN_SHAPES = [
  { id: "pin", label: "Pino Clássico" },
  { id: "circle", label: "Círculo" },
  { id: "diamond", label: "Diamante" },
  { id: "numbered", label: "Numerado" },
];

export const HEATMAP_GRADIENTS = {
  thermal: {
    id: "thermal",
    label: "Térmico Clássico",
    stops: {
      0.15: "#1d4ed8",
      0.4: "#06b6d4",
      0.62: "#22c55e",
      0.82: "#eab308",
      1.0: "#ef4444",
    },
    css: "linear-gradient(90deg, #1d4ed8, #06b6d4, #22c55e, #eab308, #ef4444)",
  },
  fire: {
    id: "fire",
    label: "Alerta / Fogo",
    stops: {
      0.15: "#6d28d9",
      0.42: "#db2777",
      0.68: "#f97316",
      0.88: "#facc15",
      1.0: "#fef08a",
    },
    css: "linear-gradient(90deg, #6d28d9, #db2777, #f97316, #facc15, #fef08a)",
  },
  ocean: {
    id: "ocean",
    label: "Oceano / Ciano",
    stops: {
      0.15: "#1e3a8a",
      0.45: "#2563eb",
      0.75: "#06b6d4",
      1.0: "#cffafe",
    },
    css: "linear-gradient(90deg, #1e3a8a, #2563eb, #06b6d4, #cffafe)",
  },
  emerald: {
    id: "emerald",
    label: "Esmeralda / Radar",
    stops: {
      0.15: "#064e3b",
      0.45: "#10b981",
      0.78: "#84cc16",
      1.0: "#fef08a",
    },
    css: "linear-gradient(90deg, #064e3b, #10b981, #84cc16, #fef08a)",
  },
};

export function createClientUid(prefix = "id") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export function getStopLetter(index) {
  if (typeof index === "number" && index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String((index ?? 0) + 1);
}

export function formatDistanceKm(km) {
  if (typeof km !== "number" || !Number.isFinite(km)) return "—";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}

export function formatDurationSeconds(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "—";
  const totalMin = Math.round(seconds / 60);
  if (totalMin < 1) return "< 1 min";
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${String(mins).padStart(2, "0")}min`;
}

export function buildCustomPinHtml({
  color = "#2563eb",
  shape = "pin",
  index = 1,
  selected = false,
}) {
  const shadow = selected
    ? "box-shadow: 0 0 0 3px #ffffff, 0 0 0 5px #0ea5e9, 0 6px 14px rgba(0,0,0,0.45);"
    : "box-shadow: 0 3px 10px rgba(0,0,0,0.38);";

  if (shape === "circle") {
    return `
      <div style="width:18px;height:18px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;${shadow}"></div>
    `;
  }

  if (shape === "diamond") {
    return `
      <div style="width:18px;height:18px;border-radius:4px;transform:rotate(45deg);background:${color};border:2px solid #ffffff;${shadow}"></div>
    `;
  }

  if (shape === "numbered") {
    const label = index > 999 ? "999" : String(index);
    const width = label.length >= 3 ? 28 : 24;
    return `
      <div style="min-width:${width}px;height:24px;padding:0 5px;border-radius:9999px;background:${color};border:2px solid #ffffff;${shadow}display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:10px;font-weight:800;font-family:system-ui,sans-serif;line-height:1;">
        ${label}
      </div>
    `;
  }

  // Pino clássico SVG
  const dropShadow = selected
    ? "filter:drop-shadow(0 0 3px #0ea5e9) drop-shadow(0 4px 8px rgba(0,0,0,0.45));"
    : "filter:drop-shadow(0 3px 6px rgba(0,0,0,0.4));";

  return `
    <div style="width:28px;height:36px;display:flex;align-items:center;justify-content:center;${dropShadow}">
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none">
        <path d="M14 34C14 34 25 22.4 25 13C25 6.92487 20.0751 2 14 2C7.92487 2 3 6.92487 3 13C3 22.4 14 34 14 34Z" fill="${color}" stroke="#ffffff" stroke-width="2.2"/>
        <circle cx="14" cy="13" r="4.2" fill="#ffffff"/>
      </svg>
    </div>
  `;
}

export function buildClusterBadgeHtml(color, count) {
  const display =
    count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
  const size = count >= 200 ? 38 : count >= 30 ? 34 : 30;
  return `
    <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.38);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:11px;line-height:1;">
      ${display}
    </div>
  `;
}

export function buildRouteStopBadgeHtml(letter, color = "#2563eb") {
  return `
    <div style="position:relative;width:32px;height:38px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;">
      <div style="width:28px;height:28px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.42);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:12px;font-family:system-ui,sans-serif;">
        ${letter}
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #ffffff;margin-top:-1px;"></div>
    </div>
  `;
}

export const SAMPLE_TRACKER_CSV = [
  "Placa;Data/Hora;Latitude;Longitude;Velocidade;Ignicao;Evento;Endereco",
  "ABC1D23;25/12/2026 08:05:10;-23,550520;-46,633308;0;Ligada;Saida Base Centro;Praca da Se - Centro, Sao Paulo",
  "ABC1D23;25/12/2026 08:14:22;-23,556840;-46,642190;42;Ligada;Em deslocamento;Av. Brigadeiro Luis Antonio, 650",
  "ABC1D23;25/12/2026 08:23:45;-23,561414;-46,655881;38;Ligada;Ponto de verificacao Paulista;Av. Paulista, 1578 - Bela Vista",
  "ABC1D23;25/12/2026 08:31:15;-23,564920;-46,668410;0;Desligada;Parada Prolongada (12 min);Rua Oscar Freire, 820 - Jardins",
  "ABC1D23;25/12/2026 08:44:02;-23,565110;-46,668590;0;Desligada;Parada Prolongada (conclusao);Rua Oscar Freire, 835 - Jardins",
  "ABC1D23;25/12/2026 08:52:40;-23,573310;-46,681900;54;Ligada;Passagem Av. Reboucas;Av. Reboucas, 2900 - Pinheiros",
  "ABC1D23;25/12/2026 09:04:11;-23,581840;-46,690120;47;Ligada;Acesso Faria Lima;Av. Brig. Faria Lima, 3477",
  "ABC1D23;25/12/2026 09:16:33;-23,595280;-46,686920;0;Ligada;Entrega / Atendimento Vila Olimpia;Rua Olimpíadas, 205 - Vila Olimpia",
  "ABC1D23;25/12/2026 09:29:50;-23,595420;-46,687050;0;Desligada;Aguardando liberacao portaria;Rua Olimpíadas, 215 - Vila Olimpia",
  "ABC1D23;25/12/2026 09:42:18;-23,587416;-46,657634;61;Ligada;Retorno Parque Ibirapuera;Av. Pedro Alvares Cabral - Ibirapuera",
  "ABC1D23;25/12/2026 09:55:04;-23,574100;-46,641820;36;Ligada;Corredor Paraiso;Rua Vergueiro, 1400 - Paraiso",
  "ABC1D23;25/12/2026 10:08:49;-23,551920;-46,634150;0;Desligada;Retorno Base Centro;Rua Boa Vista, 254 - Centro",
].join("\n");
