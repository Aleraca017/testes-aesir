// Exportador Canvas 2D HiDPI de alta fidelidade para gerar PNG do mapa Leaflet
// (Tiles + Heatmap + Trajetos/Rotas + Pins/Rótulos + Cabeçalho e Legenda).

import {
  HEATMAP_GRADIENTS,
  MAP_TILE_STYLES,
  formatDistanceKm,
  formatDurationSeconds,
  getStopLetter,
} from "./monta-mapas-utils";

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function resolveTileUrl(template, { x, y, z, subdomains = [] }) {
  const sub =
    subdomains.length > 0
      ? subdomains[Math.abs(x + y) % subdomains.length]
      : "a";
  return template
    .replace("{s}", sub)
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y))
    .replace("{r}", "");
}

async function fetchCorsTileBitmap(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      mode: "cors",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (typeof createImageBitmap === "function") {
      return await createImageBitmap(blob);
    }
    const objectUrl = URL.createObjectURL(blob);
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      img.src = objectUrl;
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function drawDirectionArrow(ctx, x1, y1, x2, y2, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 28) return;

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

function drawPinShape(ctx, x, y, { color = "#2563eb", shape = "pin", index = 1 }) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (shape === "diamond") {
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    drawRoundedRect(ctx, -7, -7, 14, 14, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (shape === "numbered") {
    const label = String(index);
    ctx.font = "bold 10px system-ui, sans-serif";
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(22, textW + 10);
    drawRoundedRect(ctx, x - pillW / 2, y - 11, pillW, 22, 11);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);
    ctx.restore();
    return;
  }

  // Pino clássico com ponta na coordenada (x, y)
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 11, y - 11, x - 11, y - 22, x, y - 30);
  ctx.bezierCurveTo(x + 11, y - 22, x + 11, y - 11, x, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  ctx.shadowColor = "transparent";
  ctx.beginPath();
  ctx.arc(x, y - 19, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();
}

function drawPinLabelPill(ctx, x, y, text, isDark, shape) {
  if (!text) return;
  const display = text.length > 36 ? `${text.slice(0, 35)}…` : text;
  const offsetY = shape === "pin" ? -38 : -18;

  ctx.save();
  ctx.font = "600 10.5px system-ui, -apple-system, sans-serif";
  const textW = ctx.measureText(display).width;
  const padX = 7;
  const boxW = textW + padX * 2;
  const boxH = 19;
  const bx = x - boxW / 2;
  const by = y + offsetY - boxH;

  ctx.shadowColor = "rgba(0,0,0,0.22)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1;
  drawRoundedRect(ctx, bx, by, boxW, boxH, 6);
  ctx.fillStyle = isDark ? "rgba(9, 9, 11, 0.9)" : "rgba(255, 255, 255, 0.94)";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1;
  ctx.strokeStyle = isDark ? "rgba(63, 63, 70, 0.9)" : "rgba(212, 212, 216, 0.95)";
  ctx.stroke();

  ctx.fillStyle = isDark ? "#fafafa" : "#09090b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(display, x, by + boxH / 2 + 0.5);
  ctx.restore();
}

function drawRouteStopMarker(ctx, x, y, letter, color) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.arc(x, y - 18, 13, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - 5, y - 6);
  ctx.lineTo(x + 5, y - 6);
  ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 11.5px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, x, y - 17.5);
  ctx.restore();
}

/**
 * Renderiza todo o estado atual do mapa Leaflet em um arquivo PNG de alta resolução.
 */
export async function exportMontaMapasToPng({
  map,
  heatmapCanvas,
  mapStyle = "auto",
  theme = "dark",
  pinLayers = [],
  routes = [],
  heatmapConfig = {},
  exportOptions = {},
}) {
  if (!map) {
    throw new Error("Mapa ainda não está pronto para exportação.");
  }

  const size = map.getSize();
  const width = Math.max(320, Math.round(size.x));
  const height = Math.max(240, Math.round(size.y));
  const scale = exportOptions.scale === 1 ? 1 : 2;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar o contexto Canvas 2D.");
  }

  ctx.scale(scale, scale);

  const isDarkMap =
    mapStyle === "satellite" ||
    (mapStyle === "auto" && theme === "dark");

  ctx.fillStyle = isDarkMap ? "#09090b" : "#f4f4f5";
  ctx.fillRect(0, 0, width, height);

  // 1. Renderiza Tiles do Mapa Base
  const tileCfg = MAP_TILE_STYLES[mapStyle] || MAP_TILE_STYLES.auto;
  const zoom = Math.round(map.getZoom());
  const tileZoom = Math.min(zoom, tileCfg.maxNativeZoom ?? 19);
  const scaleDiff = Math.pow(2, zoom - tileZoom);
  const tileSizeOnScreen = 256 * scaleDiff;

  const topLeftLatLng = map.containerPointToLatLng([0, 0]);
  const bottomRightLatLng = map.containerPointToLatLng([width, height]);
  const topLeftPx = map.project(topLeftLatLng, tileZoom);
  const bottomRightPx = map.project(bottomRightLatLng, tileZoom);

  const maxTileIdx = Math.pow(2, tileZoom);
  const minTx = Math.floor(topLeftPx.x / 256);
  const maxTx = Math.floor(bottomRightPx.x / 256);
  const minTy = Math.max(0, Math.floor(topLeftPx.y / 256));
  const maxTy = Math.min(maxTileIdx - 1, Math.floor(bottomRightPx.y / 256));

  const tileTasks = [];
  for (let tx = minTx; tx <= maxTx; tx += 1) {
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      const wrappedX = ((tx % maxTileIdx) + maxTileIdx) % maxTileIdx;
      const url = resolveTileUrl(tileCfg.url, {
        x: wrappedX,
        y: ty,
        z: tileZoom,
        subdomains: tileCfg.subdomains,
      });
      const drawX = (tx * 256 - topLeftPx.x) * scaleDiff;
      const drawY = (ty * 256 - topLeftPx.y) * scaleDiff;
      tileTasks.push(
        fetchCorsTileBitmap(url).then((bmp) => ({ bmp, drawX, drawY }))
      );
    }
  }

  const loadedTiles = await Promise.all(tileTasks);
  let loadedCount = 0;

  ctx.save();
  if (mapStyle === "auto" && theme === "dark") {
    ctx.filter = "invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%)";
  }
  for (const t of loadedTiles) {
    if (t.bmp) {
      loadedCount += 1;
      ctx.drawImage(
        t.bmp,
        t.drawX,
        t.drawY,
        tileSizeOnScreen + 0.6,
        tileSizeOnScreen + 0.6
      );
      if (typeof t.bmp.close === "function") t.bmp.close();
    }
  }
  ctx.restore();

  // Grade discreta de fallback caso nenhum tile tenha carregado (ex.: ambiente offline)
  if (loadedCount === 0) {
    ctx.save();
    ctx.strokeStyle = isDarkMap
      ? "rgba(255,255,255,0.06)"
      : "rgba(0,0,0,0.06)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < width; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }
    for (let gy = 0; gy < height; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Renderiza Heatmap (se ativo)
  if (heatmapConfig?.enabled && heatmapCanvas) {
    ctx.save();
    ctx.drawImage(heatmapCanvas, 0, 0, width, height);
    ctx.restore();
  }

  // 3. Renderiza Trajetos das Planilhas (se habilitados)
  for (const layer of pinLayers) {
    if (!layer.visible || !layer.connectTrajectory || layer.points.length < 2) {
      continue;
    }
    const pts = layer.points.map((p) =>
      map.latLngToContainerPoint([p.latitude, p.longitude])
    );

    ctx.save();
    ctx.beginPath();
    pts.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = 0.7;
    ctx.stroke();

    ctx.strokeStyle = layer.color || "#2563eb";
    ctx.lineWidth = 2.6;
    ctx.globalAlpha = 0.92;
    ctx.stroke();

    for (let i = 0; i < pts.length - 1; i += 1) {
      drawDirectionArrow(
        ctx,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y,
        layer.color || "#2563eb"
      );
    }
    ctx.restore();
  }

  // 4. Renderiza Rotas Visíveis
  for (const route of routes) {
    if (!route.visible) continue;
    const coords =
      route.result?.coordinates?.length >= 2
        ? route.result.coordinates
        : route.stops
            .filter(
              (s) =>
                s &&
                typeof s.latitude === "number" &&
                typeof s.longitude === "number"
            )
            .map((s) => [s.latitude, s.longitude]);

    if (coords.length >= 2) {
      const screenPts = coords.map((c) => map.latLngToContainerPoint(c));
      const weight = Number(route.weight) || 4.5;
      const isDashed =
        route.dashed || route.mode === "straight_line" || route.result?.fallback;

      ctx.save();
      ctx.beginPath();
      screenPts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (isDashed) ctx.setLineDash([8, 8]);

      ctx.strokeStyle = isDarkMap ? "rgba(0,0,0,0.75)" : "rgba(255,255,255,0.85)";
      ctx.lineWidth = weight + 3;
      ctx.stroke();

      ctx.strokeStyle = route.color || "#2563eb";
      ctx.lineWidth = weight;
      ctx.stroke();
      ctx.restore();
    }

    if (route.showStops !== false) {
      (route.stops || []).forEach((stop, idx) => {
        if (
          !stop ||
          typeof stop.latitude !== "number" ||
          typeof stop.longitude !== "number"
        ) {
          return;
        }
        const pt = map.latLngToContainerPoint([stop.latitude, stop.longitude]);
        drawRouteStopMarker(
          ctx,
          pt.x,
          pt.y,
          getStopLetter(idx),
          route.color || "#2563eb"
        );
      });
    }
  }

  // 5. Renderiza Pins e Rótulos
  const showLabels = Boolean(exportOptions.showPinLabels);
  const labelQueue = [];

  for (const layer of pinLayers) {
    if (!layer.visible || layer.showPins === false) continue;
    const shape = layer.shape || "pin";
    const color = layer.color || "#2563eb";

    layer.points.forEach((pt, idx) => {
      const screen = map.latLngToContainerPoint([pt.latitude, pt.longitude]);
      if (
        screen.x < -40 ||
        screen.x > width + 40 ||
        screen.y < -40 ||
        screen.y > height + 40
      ) {
        return;
      }

      drawPinShape(ctx, screen.x, screen.y, {
        color: pt.color || color,
        shape,
        index: idx + 1,
      });

      if (showLabels && pt.title) {
        labelQueue.push({
          x: screen.x,
          y: screen.y,
          title: pt.title,
          shape,
        });
      }
    });
  }

  // Desenha rótulos com leve prevenção de sobreposição
  if (labelQueue.length > 0) {
    const placed = [];
    for (const lbl of labelQueue.slice(0, 120)) {
      const overlap = placed.some(
        (p) => Math.abs(p.x - lbl.x) < 75 && Math.abs(p.y - lbl.y) < 22
      );
      if (overlap) continue;
      placed.push(lbl);
      drawPinLabelPill(ctx, lbl.x, lbl.y, lbl.title, isDarkMap, lbl.shape);
    }
  }

  // 6. Cabeçalho e Legenda Opcionais no PNG
  const titleText = (exportOptions.title || "").trim();
  const subtitleText = (exportOptions.subtitle || "").trim();
  const includeHeader = Boolean(exportOptions.includeHeader && (titleText || subtitleText));

  if (includeHeader) {
    ctx.save();
    const maxCardW = Math.min(380, width - 32);
    const pad = 14;
    const hasSub = Boolean(subtitleText);
    const cardH = hasSub ? 70 : 48;

    drawRoundedRect(ctx, 16, 16, maxCardW, cardH, 12);
    ctx.fillStyle = isDarkMap
      ? "rgba(9, 9, 11, 0.88)"
      : "rgba(255, 255, 255, 0.92)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isDarkMap
      ? "rgba(63, 63, 70, 0.85)"
      : "rgba(228, 228, 231, 0.95)";
    ctx.stroke();

    ctx.fillStyle = isDarkMap ? "#fafafa" : "#09090b";
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const mainTitle = titleText || "Mapa Operacional AESIR";
    ctx.fillText(
      mainTitle.length > 42 ? `${mainTitle.slice(0, 41)}…` : mainTitle,
      16 + pad,
      16 + 12,
      maxCardW - pad * 2
    );

    if (hasSub) {
      ctx.fillStyle = isDarkMap ? "#a1a1aa" : "#52525b";
      ctx.font = "500 11px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        subtitleText.length > 56
          ? `${subtitleText.slice(0, 55)}…`
          : subtitleText,
        16 + pad,
        16 + 34,
        maxCardW - pad * 2
      );
    }
    ctx.restore();
  }

  if (exportOptions.includeLegend) {
    const legendRows = [];
    for (const layer of pinLayers) {
      if (!layer.visible || layer.points.length === 0) continue;
      legendRows.push({
        type: "pin",
        color: layer.color || "#2563eb",
        label: `${layer.name} (${layer.points.length})`,
      });
    }
    for (const r of routes) {
      if (!r.visible) continue;
      const dist = r.result?.distanceKm
        ? ` • ${formatDistanceKm(r.result.distanceKm)}`
        : "";
      const dur = r.result?.durationSeconds
        ? ` (${formatDurationSeconds(r.result.durationSeconds)})`
        : "";
      legendRows.push({
        type: "route",
        color: r.color || "#2563eb",
        label: `${r.name}${dist}${dur}`,
      });
    }

    const hasHeat = Boolean(heatmapConfig?.enabled);
    if (legendRows.length > 0 || hasHeat) {
      ctx.save();
      const boxW = Math.min(280, width - 32);
      const rowH = 19;
      const heatH = hasHeat ? 34 : 0;
      const boxH = 22 + legendRows.length * rowH + heatH;
      const bx = 16;
      const by = height - boxH - 16;

      drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
      ctx.fillStyle = isDarkMap
        ? "rgba(9, 9, 11, 0.88)"
        : "rgba(255, 255, 255, 0.92)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isDarkMap
        ? "rgba(63, 63, 70, 0.85)"
        : "rgba(228, 228, 231, 0.95)";
      ctx.stroke();

      let curY = by + 12;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";

      for (const item of legendRows) {
        if (item.type === "route") {
          ctx.beginPath();
          ctx.moveTo(bx + 12, curY + 7);
          ctx.lineTo(bx + 26, curY + 7);
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(bx + 19, curY + 7, 5, 0, Math.PI * 2);
          ctx.fillStyle = item.color;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }

        ctx.fillStyle = isDarkMap ? "#e4e4e7" : "#18181b";
        ctx.font = "600 11px system-ui, sans-serif";
        ctx.fillText(item.label, bx + 34, curY + 7.5, boxW - 46);
        curY += rowH;
      }

      if (hasHeat) {
        const gradMeta =
          HEATMAP_GRADIENTS[heatmapConfig.gradient || "thermal"] ||
          HEATMAP_GRADIENTS.thermal;
        ctx.fillStyle = isDarkMap ? "#a1a1aa" : "#52525b";
        ctx.font = "600 10px system-ui, sans-serif";
        ctx.fillText("Mapa de Calor (Baixa → Alta)", bx + 12, curY + 6);

        const barX = bx + 12;
        const barY = curY + 15;
        const barW = boxW - 24;
        const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        Object.entries(gradMeta.stops).forEach(([stop, col]) => {
          grad.addColorStop(Number(stop), col);
        });
        drawRoundedRect(ctx, barX, barY, barW, 8, 4);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Carimbo discreto no canto inferior direito
  ctx.save();
  const dateStamp = new Date().toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
  const stamp = `${tileCfg.attribution} • AESIR Monta Mapas • ${dateStamp}`;
  ctx.font = "500 10px system-ui, sans-serif";
  const stW = ctx.measureText(stamp).width;
  drawRoundedRect(ctx, width - stW - 24, height - 26, stW + 14, 18, 5);
  ctx.fillStyle = isDarkMap ? "rgba(9,9,11,0.72)" : "rgba(255,255,255,0.78)";
  ctx.fill();
  ctx.fillStyle = isDarkMap ? "#a1a1aa" : "#52525b";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(stamp, width - 17, height - 17);
  ctx.restore();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Não foi possível gerar o arquivo PNG."));
      },
      "image/png",
      1
    );
  });

  return {
    blob,
    tilesLoaded: loadedCount,
    tilesTotal: loadedTiles.length,
    width: canvas.width,
    height: canvas.height,
  };
}
