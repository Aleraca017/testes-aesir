// Configurações visuais e utilitários geográficos do SGR (Sistema de Gestão de Riscos / Rotas)

export const CADASTRO_ORDER = [
  "agentes_aesir",
  "agentes_sci2",
  "isystems",
  "ihs",
  "sba",
];

export const CADASTROS_META = {
  agentes_aesir: {
    id: "agentes_aesir",
    categoria: "agentes",
    label: "Agentes Cadastrados",
    shortLabel: "Agentes AESIR",
    description: "Agentes de campo cadastrados no AESIR",
    color: "#10b981",
    inactiveColor: "#ef4444",
    shape: "circle",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
  },
  agentes_sci2: {
    id: "agentes_sci2",
    categoria: "agentes",
    label: "Agentes Base SCI2",
    shortLabel: "Base SCI2",
    description: "Agentes e guinchos sincronizados da base SCI2",
    color: "#8b5cf6",
    guinchoColor: "#f59e0b",
    shape: "diamond",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400",
    dotClass: "bg-violet-500",
  },
  isystems: {
    id: "isystems",
    categoria: "torres",
    label: "I-Systems (TIM)",
    shortLabel: "I-Systems",
    description: "Armários e MSANs I-Systems / TIM",
    color: "#06b6d4",
    shape: "square",
    badgeClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400",
    dotClass: "bg-cyan-500",
  },
  ihs: {
    id: "ihs",
    categoria: "torres",
    label: "IHS Towers (Vertis)",
    shortLabel: "IHS Towers",
    description: "Torres e sites da base IHS Towers",
    color: "#6366f1",
    shape: "shield",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
    dotClass: "bg-indigo-500",
  },
  sba: {
    id: "sba",
    categoria: "torres",
    label: "SBA Towers",
    shortLabel: "SBA Towers",
    description: "Torres e sites da base SBA",
    color: "#f97316",
    shape: "hexagon",
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400",
    dotClass: "bg-orange-500",
  },
};

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km) {
  if (typeof km !== "number" || !Number.isFinite(km)) return "—";
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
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

export function formatTelefone(telefone) {
  const digits = String(telefone ?? "").replace(/\D/g, "");
  if (!digits) return "Não informado";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return digits;
}

export function getGoogleMapsPointUrl(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function getStopLetter(index) {
  if (typeof index === "number" && index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String((index ?? 0) + 1);
}

export function getStopRole(index, totalCount) {
  if (index === 0) return "origin";
  if (totalCount >= 2 && index === totalCount - 1) return "destination";
  return "waypoint";
}

export function getGoogleMapsDirectionsUrl(stops = []) {
  const valid = Array.isArray(stops)
    ? stops.filter(
        (s) =>
          s &&
          typeof s.latitude === "number" &&
          typeof s.longitude === "number"
      )
    : [];
  if (valid.length < 2) return null;

  const first = valid[0];
  const last = valid[valid.length - 1];
  const middle = valid.slice(1, -1);

  const params = new URLSearchParams({
    api: "1",
    origin: `${first.latitude},${first.longitude}`,
    destination: `${last.latitude},${last.longitude}`,
  });

  if (middle.length > 0) {
    params.set(
      "waypoints",
      middle.map((s) => `${s.latitude},${s.longitude}`).join("|")
    );
  }

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function getItemDisplayTitle(item) {
  if (!item) return "Ponto";
  if (item.fonte === "agentes_aesir" || item.fonte === "agentes_sci2") {
    return item.nome || "Agente";
  }
  return item.codigo || item.nome || "Torre";
}

export function getItemDisplaySubtitle(item) {
  if (!item) return "";
  if (item.fonte === "agentes_aesir") {
    return [item.nomeGrupo, [item.cidade, item.uf].filter(Boolean).join("/")]
      .filter(Boolean)
      .join(" • ");
  }
  if (item.fonte === "agentes_sci2") {
    return [
      item.usuGuincho ? "Guincho" : "Agente SCI2",
      item.ativo ? "Ativo" : "Inativo",
    ].join(" • ");
  }
  return [
    item.fonteLabel,
    [item.cidade, item.uf].filter(Boolean).join("/"),
  ]
    .filter(Boolean)
    .join(" • ");
}

export function buildPinSvgHtml(item, isSelected = false) {
  const ring = isSelected
    ? "box-shadow: 0 0 0 3px rgba(255,255,255,0.95), 0 0 0 5px #2563eb, 0 6px 14px rgba(0,0,0,0.45); transform: scale(1.16);"
    : "box-shadow: 0 3px 10px rgba(0,0,0,0.38);";

  if (item.fonte === "agentes_aesir") {
    const bg = item.ativo === false ? "#ef4444" : "#10b981";
    const border = item.ativo === false ? "#fecaca" : "#ffffff";
    return `
      <div style="width:30px;height:30px;border-radius:9999px;background:${bg};border:2.5px solid ${border};display:flex;align-items:center;justify-content:center;${ring}transition:transform 0.15s ease;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <polyline points="16 11 18 13 22 9"/>
        </svg>
      </div>
    `;
  }

  if (item.fonte === "agentes_sci2") {
    const isGuincho = Boolean(item.usuGuincho);
    const bg = isGuincho ? "#f59e0b" : "#8b5cf6";
    const opacity = item.ativo ? "1" : "0.62";
    const innerIcon = isGuincho
      ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(-45deg)"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`
      : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(-45deg)"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`;

    return `
      <div style="width:26px;height:26px;border-radius:6px;transform:rotate(45deg);background:${bg};opacity:${opacity};border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">
        ${innerIcon}
      </div>
    `;
  }

  if (item.fonte === "isystems") {
    return `
      <div style="width:26px;height:26px;border-radius:7px;background:#06b6d4;border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="16" height="8" x="4" y="3" rx="2"/>
          <rect width="16" height="8" x="4" y="13" rx="2"/>
          <line x1="8" x2="8.01" y1="7" y2="7"/>
          <line x1="8" x2="8.01" y1="17" y2="17"/>
        </svg>
      </div>
    `;
  }

  if (item.fonte === "ihs") {
    const selectedOutline = isSelected
      ? "filter:drop-shadow(0 0 4px #2563eb) drop-shadow(0 3px 6px rgba(0,0,0,0.45));transform:scale(1.16);"
      : "filter:drop-shadow(0 3px 5px rgba(0,0,0,0.4));";
    return `
      <div style="width:30px;height:32px;display:flex;align-items:center;justify-content:center;${selectedOutline}">
        <svg width="28" height="30" viewBox="0 0 28 30">
          <path d="M14 28L2.5 8.5C1.5 6.8 2.7 4.5 4.7 4.5H23.3C25.3 4.5 26.5 6.8 25.5 8.5L14 28Z" fill="#6366f1" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="14" cy="11.5" r="2.2" fill="#ffffff"/>
          <path d="M10.5 9.5a4.5 4.5 0 0 0 0 4M17.5 9.5a4.5 4.5 0 0 1 0 4" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" fill="none"/>
        </svg>
      </div>
    `;
  }

  // SBA Towers -> Hexágono Laranja
  const sbaOutline = isSelected
    ? "filter:drop-shadow(0 0 4px #2563eb) drop-shadow(0 3px 6px rgba(0,0,0,0.45));transform:scale(1.16);"
    : "filter:drop-shadow(0 3px 5px rgba(0,0,0,0.4));";
  return `
    <div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;${sbaOutline}">
      <svg width="26" height="26" viewBox="0 0 26 26">
        <polygon points="13,1.5 23,7.2 23,18.8 13,24.5 3,18.8 3,7.2" fill="#f97316" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        <path d="M13 8v8M9.5 17.5L13 13l3.5 4.5M10.5 10.5a3.5 3.5 0 0 1 5 0" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>
    </div>
  `;
}

export function buildClusterHtml(cadastroId, count) {
  const meta = CADASTROS_META[cadastroId] || CADASTROS_META.agentes_aesir;
  const display = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : String(count);
  const size = count >= 500 ? 40 : count >= 50 ? 36 : 32;

  let borderRadius = "9999px";
  let extraTransform = "";
  let innerTransform = "";

  if (cadastroId === "isystems") {
    borderRadius = "9px";
  } else if (cadastroId === "agentes_sci2") {
    borderRadius = "7px";
    extraTransform = "transform:rotate(45deg);";
    innerTransform = "transform:rotate(-45deg);";
  } else if (cadastroId === "sba") {
    borderRadius = "10px";
  }

  return `
    <div style="width:${size}px;height:${size}px;border-radius:${borderRadius};${extraTransform}background:${meta.color};border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.38);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:700;font-size:11px;line-height:1;">
      <span style="${innerTransform}">${display}</span>
    </div>
  `;
}

export function buildRouteMarkerHtml(letter, role = "waypoint") {
  const bg =
    role === "origin"
      ? "#16a34a"
      : role === "destination"
      ? "#e11d48"
      : "#d97706";
  const ring =
    role === "origin"
      ? "rgba(22, 163, 74, 0.28)"
      : role === "destination"
      ? "rgba(225, 29, 72, 0.28)"
      : "rgba(217, 119, 6, 0.28)";
  return `
    <div style="position:relative;width:36px;height:42px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;">
      <div style="width:32px;height:32px;border-radius:9999px;background:${bg};border:3px solid #ffffff;box-shadow:0 0 0 5px ${ring}, 0 6px 14px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;font-weight:800;font-size:14px;font-family:system-ui,sans-serif;">
        ${letter}
      </div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #ffffff;margin-top:-2px;"></div>
    </div>
  `;
}

export function getCanvasMarkerStyle(item) {
  switch (item.fonte) {
    case "agentes_aesir":
      return {
        radius: 6,
        fillColor: item.ativo === false ? "#ef4444" : "#10b981",
        color: "#ffffff",
        weight: 1.5,
        fillOpacity: 0.9,
        opacity: 0.95,
      };
    case "agentes_sci2":
      return {
        radius: 5.5,
        fillColor: item.usuGuincho ? "#f59e0b" : "#8b5cf6",
        color: "#ffffff",
        weight: 1.5,
        fillOpacity: 0.88,
        opacity: 0.9,
      };
    case "isystems":
      return {
        radius: 5.5,
        fillColor: "#06b6d4",
        color: "#083344",
        weight: 1.5,
        fillOpacity: 0.85,
        opacity: 0.95,
      };
    case "ihs":
      return {
        radius: 5,
        fillColor: "#6366f1",
        color: "#ffffff",
        weight: 1.2,
        fillOpacity: 0.82,
        opacity: 0.9,
      };
    case "sba":
    default:
      return {
        radius: 5,
        fillColor: "#f97316",
        color: "#431407",
        weight: 1.2,
        fillOpacity: 0.82,
        opacity: 0.9,
      };
  }
}
