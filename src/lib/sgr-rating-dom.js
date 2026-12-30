// Helpers DOM puros (sem React e sem innerHTML) para renderizar estrelas (0,5) e gráfico de radar SVG nos popups do Leaflet (SGR).

import {
  RATING_MAX_SCORE,
  formatRatingMedia,
  getRadarAxisLabel,
  roundRatingToHalfStar,
} from "@/lib/agente-rating";

const SVG_NS = "http://www.w3.org/2000/svg";
const STAR_PATH =
  "M12 2.2l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.1l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z";

let domUidCounter = 0;
function nextDomUid(prefix) {
  domUidCounter += 1;
  return `${prefix}-${domUidCounter}`;
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Cria linha horizontal com 5 estrelas (cheia, meia ou vazia) + média e contagem.
 */
export function createSafeStarsRowElement(
  estrelas,
  media,
  quantidade,
  { size = 14 } = {}
) {
  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.alignItems = "center";
  row.style.gap = "6px";
  row.style.flexWrap = "wrap";

  const qty = Number(quantidade) || 0;
  const resolvedMedia =
    media !== null && media !== undefined && Number.isFinite(Number(media))
      ? Number(media)
      : null;
  const resolvedEstrelas =
    estrelas !== undefined &&
    estrelas !== null &&
    Number.isFinite(Number(estrelas))
      ? Math.max(0, Math.min(RATING_MAX_SCORE, Number(estrelas)))
      : roundRatingToHalfStar(resolvedMedia);

  if (qty <= 0 && resolvedEstrelas <= 0 && resolvedMedia === null) {
    const empty = document.createElement("span");
    empty.textContent = "Sem avaliações";
    empty.style.fontSize = "11px";
    empty.style.fontStyle = "italic";
    empty.style.opacity = "0.65";
    row.appendChild(empty);
    return row;
  }

  const starsWrap = document.createElement("div");
  starsWrap.style.display = "inline-flex";
  starsWrap.style.alignItems = "center";
  starsWrap.style.gap = "2px";

  const uid = nextDomUid("sgr-star");
  for (let i = 1; i <= 5; i += 1) {
    const svg = createSvgEl("svg", {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
    });

    svg.appendChild(
      createSvgEl("path", {
        d: STAR_PATH,
        fill: "rgba(161,161,170,0.28)",
        stroke: "rgba(161,161,170,0.55)",
        "stroke-width": "1",
        "stroke-linejoin": "round",
      })
    );

    if (resolvedEstrelas >= i) {
      svg.appendChild(
        createSvgEl("path", {
          d: STAR_PATH,
          fill: "#f59e0b",
          stroke: "#d97706",
          "stroke-width": "0.7",
          "stroke-linejoin": "round",
        })
      );
    } else if (resolvedEstrelas >= i - 0.5) {
      const clipId = `${uid}-${i}`;
      const defs = createSvgEl("defs");
      const clipPath = createSvgEl("clipPath", { id: clipId });
      clipPath.appendChild(
        createSvgEl("rect", { x: 0, y: 0, width: 12, height: 24 })
      );
      defs.appendChild(clipPath);
      svg.appendChild(defs);
      svg.appendChild(
        createSvgEl("path", {
          d: STAR_PATH,
          fill: "#f59e0b",
          stroke: "#d97706",
          "stroke-width": "0.7",
          "stroke-linejoin": "round",
          "clip-path": `url(#${clipId})`,
        })
      );
    }

    starsWrap.appendChild(svg);
  }

  row.appendChild(starsWrap);

  if (resolvedMedia !== null) {
    const mediaEl = document.createElement("span");
    mediaEl.textContent = formatRatingMedia(resolvedMedia, 1);
    mediaEl.style.fontSize = "12px";
    mediaEl.style.fontWeight = "700";
    row.appendChild(mediaEl);
  }

  if (qty > 0) {
    const countEl = document.createElement("span");
    countEl.textContent = `(${qty} ${qty === 1 ? "aval." : "avals."})`;
    countEl.style.fontSize = "10.5px";
    countEl.style.opacity = "0.72";
    row.appendChild(countEl);
  }

  return row;
}

function pentagonPoint(cx, cy, radius, index, total = 5) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;
  return {
    x: cx + radius * Math.cos(angle),
    y: cy + radius * Math.sin(angle),
    cos: Math.cos(angle),
  };
}

/**
 * Cria gráfico de radar pentágono (5 eixos, escala 1 a 5) em SVG DOM puro para popup Leaflet.
 */
export function createSafeRadarSvgElement(eixos = [], { width = 264, height = 200 } = {}) {
  const safeEixos = Array.isArray(eixos) ? eixos.slice(0, 5) : [];
  while (safeEixos.length < 5) {
    safeEixos.push({ label: `Critério ${safeEixos.length + 1}`, media: 0 });
  }

  const vbW = 320;
  const vbH = 240;
  const cx = vbW / 2;
  const cy = vbH / 2 + 4;
  const maxR = 72;

  const svg = createSvgEl("svg", {
    viewBox: `0 0 ${vbW} ${vbH}`,
    width: "100%",
  });
  svg.style.display = "block";
  svg.style.maxWidth = `${width}px`;
  svg.style.maxHeight = `${height}px`;
  svg.style.margin = "0 auto";
  svg.style.overflow = "visible";

  // Anéis concêntricos
  for (let ring = 1; ring <= 5; ring += 1) {
    const r = (ring / RATING_MAX_SCORE) * maxR;
    const pts = [0, 1, 2, 3, 4]
      .map((i) => {
        const p = pentagonPoint(cx, cy, r, i, 5);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
    svg.appendChild(
      createSvgEl("polygon", {
        points: pts,
        fill: ring === 5 ? "rgba(245,158,11,0.05)" : "none",
        stroke: "rgba(148,163,184,0.48)",
        "stroke-width": ring === 5 ? "1.1" : "0.7",
        ...(ring < 5 ? { "stroke-dasharray": "2 2" } : {}),
      })
    );
  }

  // Eixos radiais
  for (let i = 0; i < 5; i += 1) {
    const pt = pentagonPoint(cx, cy, maxR, i, 5);
    svg.appendChild(
      createSvgEl("line", {
        x1: cx,
        y1: cy,
        x2: pt.x.toFixed(1),
        y2: pt.y.toFixed(1),
        stroke: "rgba(148,163,184,0.45)",
        "stroke-width": "0.7",
      })
    );
  }

  // Polígono de valores
  const valuePts = safeEixos.map((item, i) => {
    const val = Math.max(0, Math.min(RATING_MAX_SCORE, Number(item?.media) || 0));
    const r = (val / RATING_MAX_SCORE) * maxR;
    return pentagonPoint(cx, cy, r, i, 5);
  });

  svg.appendChild(
    createSvgEl("polygon", {
      points: valuePts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
      fill: "rgba(245,158,11,0.3)",
      stroke: "#f59e0b",
      "stroke-width": "1.8",
      "stroke-linejoin": "round",
    })
  );

  // Vértices e rótulos
  for (let i = 0; i < 5; i += 1) {
    const item = safeEixos[i];
    const vp = valuePts[i];
    const dot = createSvgEl("circle", {
      cx: vp.x.toFixed(1),
      cy: vp.y.toFixed(1),
      r: "3.3",
      fill: "#f59e0b",
      stroke: "#ffffff",
      "stroke-width": "1.2",
    });
    const dotTitle = createSvgEl("title");
    dotTitle.textContent = `${item?.label || getRadarAxisLabel(item, i)}: ${formatRatingMedia(
      item?.media,
      2
    )} / 5`;
    dot.appendChild(dotTitle);
    svg.appendChild(dot);

    const lp = pentagonPoint(cx, cy, maxR + 18, i, 5);
    let anchor = "middle";
    if (lp.cos > 0.25) anchor = "start";
    else if (lp.cos < -0.25) anchor = "end";
    const dy = i === 0 ? -4 : i === 2 || i === 3 ? 6 : 0;

    const rawLabel = item?.label || getRadarAxisLabel(item, i);
    const shortLabel =
      rawLabel.length > 14 ? `${rawLabel.slice(0, 13).trimEnd()}…` : rawLabel;

    const labelEl = createSvgEl("text", {
      x: lp.x.toFixed(1),
      y: (lp.y + dy).toFixed(1),
      "text-anchor": anchor,
      "font-size": "9.5",
      "font-weight": "600",
      fill: "currentColor",
    });
    labelEl.style.opacity = "0.85";
    labelEl.textContent = shortLabel;
    svg.appendChild(labelEl);

    const valEl = createSvgEl("text", {
      x: lp.x.toFixed(1),
      y: (lp.y + dy + 11).toFixed(1),
      "text-anchor": anchor,
      "font-size": "9.5",
      "font-weight": "700",
      fill: "#d97706",
    });
    valEl.textContent = formatRatingMedia(item?.media, 1);
    svg.appendChild(valEl);
  }

  return svg;
}
