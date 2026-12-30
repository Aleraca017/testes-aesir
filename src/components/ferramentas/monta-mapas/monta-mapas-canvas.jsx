"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import "leaflet/dist/leaflet.css";
import "./monta-mapas.css";
import { useTheme } from "@/components/theme-provider";
import {
  HEATMAP_GRADIENTS,
  MAP_TILE_STYLES,
  buildClusterBadgeHtml,
  buildCustomPinHtml,
  buildRouteStopBadgeHtml,
  getStopLetter,
} from "@/lib/monta-mapas-utils";
import { cn } from "@/lib/utils";

const BRAZIL_CENTER = [-14.235, -51.925];
const BRAZIL_ZOOM = 4;
const MAX_DOM_PINS = 450;
const MAX_PERMANENT_LABELS = 100;

function createHeatBrushCanvas(radius, blur) {
  const r = Math.max(4, radius);
  const b = Math.max(2, blur);
  const fullR = r + b;
  const size = fullR * 2;
  const circle = document.createElement("canvas");
  circle.width = size;
  circle.height = size;
  const ctx = circle.getContext("2d");
  if (!ctx) return { canvas: circle, radius: fullR };

  ctx.shadowOffsetX = size;
  ctx.shadowOffsetY = size;
  ctx.shadowBlur = b;
  ctx.shadowColor = "black";
  ctx.beginPath();
  ctx.arc(-fullR, -fullR, r, 0, Math.PI * 2, true);
  ctx.closePath();
  ctx.fill();
  return { canvas: circle, radius: fullR };
}

function createGradientPalette(stops) {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8ClampedArray(256 * 4);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [stop, color] of Object.entries(stops || {})) {
    grad.addColorStop(Number(stop), color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1, 256);
  return ctx.getImageData(0, 0, 1, 256).data;
}

function createLeafletHeatLayer(L) {
  return L.Layer.extend({
    initialize(points = [], options = {}) {
      this._points = points;
      this._options = {
        radius: 24,
        blur: 18,
        opacity: 0.78,
        gradientId: "thermal",
        ...options,
      };
      this._canvas = null;
      this._brush = null;
      this._palette = null;
    },

    onAdd(map) {
      this._map = map;
      if (!this._canvas) {
        this._canvas = L.DomUtil.create("canvas", "leaflet-heatmap-layer");
        this._canvas.style.pointerEvents = "none";
        this._canvas.style.position = "absolute";
        this._canvas.style.top = "0";
        this._canvas.style.left = "0";
      }

      const pane = map.getPanes().overlayPane;
      pane.appendChild(this._canvas);

      this._rebuildAssets();
      this._reset();

      map.on("moveend zoomend resize viewreset", this._reset, this);
    },

    onRemove(map) {
      map.off("moveend zoomend resize viewreset", this._reset, this);
      if (this._canvas && this._canvas.parentNode) {
        this._canvas.parentNode.removeChild(this._canvas);
      }
      this._map = null;
    },

    getCanvas() {
      return this._canvas;
    },

    setPoints(points = []) {
      this._points = Array.isArray(points) ? points : [];
      this._redraw();
    },

    setHeatOptions(nextOpts = {}) {
      const prev = this._options;
      this._options = { ...prev, ...nextOpts };
      if (
        prev.radius !== this._options.radius ||
        prev.blur !== this._options.blur ||
        prev.gradientId !== this._options.gradientId
      ) {
        this._rebuildAssets();
      }
      this._redraw();
    },

    _rebuildAssets() {
      this._brush = createHeatBrushCanvas(
        this._options.radius,
        this._options.blur
      );
      const gradMeta =
        HEATMAP_GRADIENTS[this._options.gradientId] || HEATMAP_GRADIENTS.thermal;
      this._palette = createGradientPalette(gradMeta.stops);
    },

    _reset() {
      if (!this._map || !this._canvas) return;
      const size = this._map.getSize();
      const topLeft = this._map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(this._canvas, topLeft);
      if (this._canvas.width !== size.x || this._canvas.height !== size.y) {
        this._canvas.width = Math.max(1, size.x);
        this._canvas.height = Math.max(1, size.y);
      }
      this._redraw();
    },

    _redraw() {
      const map = this._map;
      const canvas = this._canvas;
      if (!map || !canvas || !this._brush || !this._palette) return;

      const width = canvas.width;
      const height = canvas.height;
      if (width <= 0 || height <= 0) return;

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.clearRect(0, 0, width, height);
      if (!this._points || this._points.length === 0) return;

      const pad = this._brush.radius;
      const bounds = map.getBounds().pad(0.2);
      const south = bounds.getSouth();
      const north = bounds.getNorth();
      const west = bounds.getWest();
      const east = bounds.getEast();

      let maxW = 1;
      for (let i = 0; i < this._points.length; i += 1) {
        const w = Number(this._points[i].weight) || 1;
        if (w > maxW) maxW = w;
      }

      const intensity = Math.max(0.15, Math.min(1.5, this._options.opacity ?? 0.78));
      const minAlpha = 0.14;

      // Grade de agregação sub-pixel para suavizar pontos sobrepostos mantendo performance
      const cell = Math.max(1, Math.round(pad / 3));
      const grid = new Map();

      for (let i = 0; i < this._points.length; i += 1) {
        const pt = this._points[i];
        if (
          pt.latitude < south ||
          pt.latitude > north ||
          pt.longitude < west ||
          pt.longitude > east
        ) {
          continue;
        }
        const px = map.latLngToContainerPoint([pt.latitude, pt.longitude]);
        if (
          px.x < -pad ||
          px.x > width + pad ||
          px.y < -pad ||
          px.y > height + pad
        ) {
          continue;
        }

        const gx = Math.round(px.x / cell);
        const gy = Math.round(px.y / cell);
        const key = `${gx}:${gy}`;
        const w = Number(pt.weight) || 1;
        const prev = grid.get(key);
        if (prev) {
          prev.weight += w;
        } else {
          grid.set(key, { x: px.x, y: px.y, weight: w });
        }
      }

      let peak = maxW;
      for (const item of grid.values()) {
        if (item.weight > peak) peak = item.weight;
      }
      const normDenom = Math.max(1, peak * 0.85);

      for (const item of grid.values()) {
        const ratio = Math.min(1, item.weight / normDenom);
        ctx.globalAlpha = Math.min(1, Math.max(minAlpha, ratio * intensity));
        ctx.drawImage(
          this._brush.canvas,
          item.x - pad,
          item.y - pad
        );
      }

      ctx.globalAlpha = 1;
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData.data;
      const palette = this._palette;
      const opacityMultiplier = Math.max(
        0.15,
        Math.min(1, this._options.opacity ?? 0.78)
      );

      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha === 0) continue;
        const offset = alpha * 4;
        data[i] = palette[offset];
        data[i + 1] = palette[offset + 1];
        data[i + 2] = palette[offset + 2];
        data[i + 3] = Math.min(245, Math.round(alpha * opacityMultiplier));
      }

      ctx.putImageData(imgData, 0, 0);
    },
  });
}

function createSafePinPopupElement(
  pin,
  layer,
  { onUseInRoute, onEditPin, onDeletePin, onCopy }
) {
  const root = document.createElement("div");
  root.style.minWidth = "220px";
  root.style.maxWidth = "290px";
  root.style.display = "flex";
  root.style.flexDirection = "column";
  root.style.gap = "8px";
  root.style.padding = "2px";

  const headerRow = document.createElement("div");
  headerRow.style.display = "flex";
  headerRow.style.alignItems = "center";
  headerRow.style.justifyContent = "space-between";
  headerRow.style.gap = "6px";

  const badge = document.createElement("span");
  badge.textContent = layer?.name || "Pin";
  const badgeColor = pin.color || layer?.color || "#2563eb";
  badge.style.fontSize = "10px";
  badge.style.fontWeight = "700";
  badge.style.textTransform = "uppercase";
  badge.style.letterSpacing = "0.04em";
  badge.style.padding = "2px 7px";
  badge.style.borderRadius = "9999px";
  badge.style.backgroundColor = `${badgeColor}20`;
  badge.style.color = badgeColor;
  badge.style.border = `1px solid ${badgeColor}55`;
  headerRow.appendChild(badge);

  if (pin.orderValue) {
    const timeEl = document.createElement("span");
    timeEl.textContent = pin.orderValue;
    timeEl.style.fontSize = "10px";
    timeEl.style.opacity = "0.7";
    headerRow.appendChild(timeEl);
  }
  root.appendChild(headerRow);

  const titleEl = document.createElement("div");
  titleEl.textContent = pin.title || "Pin";
  titleEl.style.fontSize = "13.5px";
  titleEl.style.fontWeight = "700";
  titleEl.style.lineHeight = "1.25";
  root.appendChild(titleEl);

  if (pin.description) {
    const descEl = document.createElement("div");
    descEl.textContent = pin.description;
    descEl.style.fontSize = "11.5px";
    descEl.style.opacity = "0.85";
    descEl.style.lineHeight = "1.35";
    descEl.style.wordBreak = "break-word";
    root.appendChild(descEl);
  }

  const details = document.createElement("div");
  details.style.display = "flex";
  details.style.flexDirection = "column";
  details.style.gap = "4px";
  details.style.padding = "7px 8px";
  details.style.borderRadius = "8px";
  details.style.border = "1px solid rgba(128,128,128,0.22)";
  details.style.background = "rgba(128,128,128,0.06)";

  if (pin.extras && typeof pin.extras === "object") {
    for (const [k, v] of Object.entries(pin.extras)) {
      if (!v) continue;
      const row = document.createElement("div");
      row.style.fontSize = "11px";
      row.style.lineHeight = "1.3";
      const lbl = document.createElement("span");
      lbl.textContent = `${k}: `;
      lbl.style.fontWeight = "600";
      lbl.style.opacity = "0.68";
      const val = document.createElement("span");
      val.textContent = String(v);
      val.style.wordBreak = "break-word";
      row.appendChild(lbl);
      row.appendChild(val);
      details.appendChild(row);
    }
  }

  const coordRow = document.createElement("div");
  coordRow.style.display = "flex";
  coordRow.style.alignItems = "center";
  coordRow.style.justifyContent = "space-between";
  coordRow.style.gap = "6px";
  coordRow.style.fontSize = "11px";

  const coordText = document.createElement("span");
  coordText.textContent = `${pin.latitude.toFixed(6)}, ${pin.longitude.toFixed(6)}`;
  coordText.style.fontFamily = "monospace";
  coordText.style.opacity = "0.85";
  coordRow.appendChild(coordText);

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copiar";
  copyBtn.style.fontSize = "10px";
  copyBtn.style.fontWeight = "600";
  copyBtn.style.padding = "1px 6px";
  copyBtn.style.borderRadius = "5px";
  copyBtn.style.border = "1px solid rgba(128,128,128,0.3)";
  copyBtn.style.background = "rgba(128,128,128,0.1)";
  copyBtn.style.cursor = "pointer";
  copyBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onCopy?.("Coordenadas", `${pin.latitude}, ${pin.longitude}`);
  });
  coordRow.appendChild(copyBtn);
  details.appendChild(coordRow);

  root.appendChild(details);

  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.gap = "6px";

  const makeAction = (label, bg, fg, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.flex = "1";
    b.style.fontSize = "11px";
    b.style.fontWeight = "600";
    b.style.padding = "5px 6px";
    b.style.borderRadius = "7px";
    b.style.border = "1px solid rgba(128,128,128,0.28)";
    b.style.background = bg;
    b.style.color = fg;
    b.style.cursor = "pointer";
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      fn();
    });
    return b;
  };

  actions.appendChild(
    makeAction("+ Rota", "rgba(37,99,235,0.14)", "#2563eb", () =>
      onUseInRoute?.(pin)
    )
  );
  actions.appendChild(
    makeAction("Editar", "rgba(128,128,128,0.12)", "inherit", () =>
      onEditPin?.(layer.id, pin)
    )
  );
  actions.appendChild(
    makeAction("Excluir", "rgba(239,68,68,0.14)", "#ef4444", () =>
      onDeletePin?.(layer.id, pin.id)
    )
  );
  root.appendChild(actions);

  return root;
}

export function MontaMapasCanvas({
  pinLayers = [],
  routes = [],
  heatmapPoints = [],
  heatmapConfig = {
    enabled: false,
    radius: 24,
    blur: 18,
    opacity: 0.78,
    gradient: "thermal",
  },
  clusteringEnabled = false,
  showPinLabels = false,
  mapStyle = "auto",
  cursorMode = "navigate",
  onMapApiReady,
  onMapClickAction,
  onMapContextMenu,
  onCloseContextMenu,
  onMoveRouteStop,
  onUsePinInRoute,
  onEditPin,
  onDeletePin,
  onCopyText,
  onCanvasModeNotice,
}) {
  const { theme } = useTheme();
  const containerRef = useRef(null);
  const leafletRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const currentTileIdRef = useRef("");
  const markersLayerRef = useRef(null);
  const routesLayerRef = useRef(null);
  const canvasRendererRef = useRef(null);
  const heatLayerRef = useRef(null);

  const [mapReady, setMapReady] = useState(false);

  const callbacksRef = useRef({
    cursorMode,
    onMapClickAction,
    onMapContextMenu,
    onCloseContextMenu,
    onMoveRouteStop,
    onUsePinInRoute,
    onEditPin,
    onDeletePin,
    onCopyText,
    onCanvasModeNotice,
  });

  useEffect(() => {
    callbacksRef.current = {
      cursorMode,
      onMapClickAction,
      onMapContextMenu,
      onCloseContextMenu,
      onMoveRouteStop,
      onUsePinInRoute,
      onEditPin,
      onDeletePin,
      onCopyText,
      onCanvasModeNotice,
    };
  }, [
    cursorMode,
    onMapClickAction,
    onMapContextMenu,
    onCloseContextMenu,
    onMoveRouteStop,
    onUsePinInRoute,
    onEditPin,
    onDeletePin,
    onCopyText,
    onCanvasModeNotice,
  ]);

  useEffect(() => {
    if (!mapReady) {
      onMapApiReady?.(null);
      return;
    }
    onMapApiReady?.({
      getMap: () => mapRef.current,
      getHeatmapCanvas: () => heatLayerRef.current?.getCanvas?.() || null,
      flyToPoint: (lat, lng, zoom = 15) => {
        if (!mapRef.current) return;
        mapRef.current.flyTo([lat, lng], zoom, { duration: 0.45 });
      },
      fitPoints: (coords = []) => {
        const L = leafletRef.current;
        const map = mapRef.current;
        if (!L || !map || !Array.isArray(coords) || coords.length === 0) return;
        const bounds = L.latLngBounds(coords);
        if (bounds.isValid()) {
          map.fitBounds(bounds.pad(0.15), { maxZoom: 15, duration: 0.5 });
        }
      },
    });
    return () => {
      onMapApiReady?.(null);
    };
  }, [mapReady, onMapApiReady]);

  const renderMarkersRef = useRef(() => {});

  const renderMarkers = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!L || !map || !markersLayer) return;

    markersLayer.clearLayers();

    const bounds = map.getBounds().pad(0.25);
    const south = bounds.getSouth();
    const north = bounds.getNorth();
    const west = bounds.getWest();
    const east = bounds.getEast();
    const zoom = map.getZoom();

    let totalVisibleCount = 0;
    const visiblePairs = [];

    for (const layer of pinLayers) {
      if (!layer.visible || layer.showPins === false) continue;
      const visible = [];
      for (let i = 0; i < layer.points.length; i += 1) {
        const pt = layer.points[i];
        if (
          pt.latitude >= south &&
          pt.latitude <= north &&
          pt.longitude >= west &&
          pt.longitude <= east
        ) {
          visible.push({ pt, index: i + 1 });
        }
      }
      totalVisibleCount += visible.length;
      if (visible.length > 0) {
        visiblePairs.push({ layer, visible });
      }
    }

    let usingCanvasFallback = false;
    let labelsDrawn = 0;

    for (const { layer, visible } of visiblePairs) {
      const layerColor = layer.color || "#2563eb";
      const layerShape = layer.shape || "pin";

      const attachPinInteractions = (marker, pt) => {
        if (showPinLabels && labelsDrawn < MAX_PERMANENT_LABELS) {
          labelsDrawn += 1;
          marker.bindTooltip(pt.title || "Pin", {
            permanent: true,
            direction: "top",
            offset: [0, layerShape === "pin" ? -32 : -12],
          });
        } else {
          marker.bindTooltip(pt.title || "Pin", {
            direction: "top",
            offset: [0, layerShape === "pin" ? -32 : -12],
          });
        }

        marker.on("contextmenu", (ev) => {
          L.DomEvent.stopPropagation(ev);
          L.DomEvent.preventDefault(ev);
          const sz = map.getSize();
          callbacksRef.current.onMapContextMenu?.({
            latitude: pt.latitude,
            longitude: pt.longitude,
            x: ev.containerPoint.x,
            y: ev.containerPoint.y,
            width: sz.x,
            height: sz.y,
            pin: pt,
          });
        });

        marker.bindPopup(
          () =>
            createSafePinPopupElement(pt, layer, {
              onUseInRoute: (item) => {
                marker.closePopup();
                callbacksRef.current.onUsePinInRoute?.(item);
              },
              onEditPin: (lId, item) => {
                marker.closePopup();
                callbacksRef.current.onEditPin?.(lId, item);
              },
              onDeletePin: (lId, pId) => {
                marker.closePopup();
                callbacksRef.current.onDeletePin?.(lId, pId);
              },
              onCopy: callbacksRef.current.onCopyText,
            }),
          { maxWidth: 310 }
        );
      };

      if (clusteringEnabled && zoom < 15 && visible.length > 35) {
        const cellSizePx = 54;
        const degPerPx = 360 / (256 * Math.pow(2, zoom));
        const stepLng = degPerPx * cellSizePx;
        const clampedLat = Math.max(-85, Math.min(85, map.getCenter().lat));
        const stepLat = Math.max(
          0.0001,
          stepLng * Math.cos((clampedLat * Math.PI) / 180)
        );

        const buckets = new Map();
        for (const entry of visible) {
          const gx = Math.floor(entry.pt.longitude / stepLng);
          const gy = Math.floor(entry.pt.latitude / stepLat);
          const key = `${gy}:${gx}`;
          let b = buckets.get(key);
          if (!b) {
            b = { sumLat: 0, sumLng: 0, entries: [] };
            buckets.set(key, b);
          }
          b.sumLat += entry.pt.latitude;
          b.sumLng += entry.pt.longitude;
          b.entries.push(entry);
        }

        for (const b of buckets.values()) {
          if (b.entries.length === 1) {
            const { pt, index } = b.entries[0];
            const iconSize = layerShape === "pin" ? [28, 36] : [22, 22];
            const iconAnchor = layerShape === "pin" ? [14, 34] : [11, 11];
            const marker = L.marker([pt.latitude, pt.longitude], {
              icon: L.divIcon({
                className: "monta-pin-icon",
                html: buildCustomPinHtml({
                  color: pt.color || layerColor,
                  shape: layerShape,
                  index,
                }),
                iconSize,
                iconAnchor,
              }),
              zIndexOffset: 120,
            });
            attachPinInteractions(marker, pt);
            marker.addTo(markersLayer);
          } else {
            const count = b.entries.length;
            const cLat = b.sumLat / count;
            const cLng = b.sumLng / count;
            const size = count >= 200 ? 38 : count >= 30 ? 34 : 30;
            const cm = L.marker([cLat, cLng], {
              icon: L.divIcon({
                className: "monta-cluster-icon",
                html: buildClusterBadgeHtml(layerColor, count),
                iconSize: [size, size],
                iconAnchor: [size / 2, size / 2],
              }),
              zIndexOffset: 60,
            });
            cm.bindTooltip(`${layer.name}: ${count} ponto(s)`, {
              direction: "top",
              offset: [0, -14],
            });
            cm.on("click", () => {
              const lats = b.entries.map((e) => e.pt.latitude);
              const lngs = b.entries.map((e) => e.pt.longitude);
              const boundsBox = L.latLngBounds(
                [Math.min(...lats), Math.min(...lngs)],
                [Math.max(...lats), Math.max(...lngs)]
              );
              if (boundsBox.isValid()) {
                map.fitBounds(boundsBox.pad(0.25), {
                  maxZoom: 16,
                  duration: 0.45,
                });
              }
            });
            cm.addTo(markersLayer);
          }
        }
        continue;
      }

      if (totalVisibleCount > MAX_DOM_PINS) {
        usingCanvasFallback = true;
        const renderer = canvasRendererRef.current;
        for (const { pt } of visible) {
          const cm = L.circleMarker([pt.latitude, pt.longitude], {
            renderer,
            radius: 5.5,
            fillColor: pt.color || layerColor,
            color: "#ffffff",
            weight: 1.5,
            fillOpacity: 0.9,
            opacity: 0.95,
          });
          attachPinInteractions(cm, pt);
          cm.addTo(markersLayer);
        }
        continue;
      }

      const iconSize = layerShape === "pin" ? [28, 36] : [22, 22];
      const iconAnchor = layerShape === "pin" ? [14, 34] : [11, 11];
      for (const { pt, index } of visible) {
        const marker = L.marker([pt.latitude, pt.longitude], {
          icon: L.divIcon({
            className: "monta-pin-icon",
            html: buildCustomPinHtml({
              color: pt.color || layerColor,
              shape: layerShape,
              index,
            }),
            iconSize,
            iconAnchor,
          }),
          zIndexOffset: 120,
        });
        attachPinInteractions(marker, pt);
        marker.addTo(markersLayer);
      }
    }

    callbacksRef.current.onCanvasModeNotice?.(usingCanvasFallback);
  }, [pinLayers, clusteringEnabled, showPinLabels]);

  useEffect(() => {
    let mounted = true;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;

      const leafletModule = await import("leaflet");
      const L = leafletModule.default || leafletModule;
      if (!mounted || !containerRef.current) return;

      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: BRAZIL_CENTER,
        zoom: BRAZIL_ZOOM,
        zoomControl: false,
        minZoom: 3,
        maxZoom: 19,
      });

      L.control.zoom({ position: "bottomright" }).addTo(map);

      canvasRendererRef.current = L.canvas({ padding: 0.5 });

      const HeatLayerClass = createLeafletHeatLayer(L);
      const heatLayer = new HeatLayerClass([], {});
      heatLayerRef.current = heatLayer;

      routesLayerRef.current = L.layerGroup().addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);

      map.on("moveend zoomend", () => {
        renderMarkersRef.current();
      });

      map.on("click", (e) => {
        callbacksRef.current.onCloseContextMenu?.();
        if (callbacksRef.current.cursorMode !== "navigate") {
          callbacksRef.current.onMapClickAction?.({
            latitude: e.latlng.lat,
            longitude: e.latlng.lng,
          });
        }
      });

      map.on("contextmenu", (e) => {
        L.DomEvent.preventDefault(e);
        const sz = map.getSize();
        callbacksRef.current.onMapContextMenu?.({
          latitude: e.latlng.lat,
          longitude: e.latlng.lng,
          x: e.containerPoint.x,
          y: e.containerPoint.y,
          width: sz.x,
          height: sz.y,
          pin: null,
        });
      });

      map.on("movestart zoomstart", () => {
        callbacksRef.current.onCloseContextMenu?.();
      });

      mapRef.current = map;
      setMapReady(true);
      renderMarkersRef.current();
    }

    initMap();

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      tileLayerRef.current = null;
      currentTileIdRef.current = "";
      markersLayerRef.current = null;
      routesLayerRef.current = null;
      heatLayerRef.current = null;
      canvasRendererRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    if (!mapReady || !containerRef.current || !mapRef.current) return;
    const observer = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false });
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [mapReady]);

  // Atualiza TileLayer conforme estilo selecionado
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map) return;

    const tileCfg = MAP_TILE_STYLES[mapStyle] || MAP_TILE_STYLES.auto;
    if (currentTileIdRef.current === tileCfg.url && tileLayerRef.current) {
      return;
    }

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    currentTileIdRef.current = tileCfg.url;
    tileLayerRef.current = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      maxNativeZoom: tileCfg.maxNativeZoom ?? 19,
      maxZoom: tileCfg.maxZoom ?? 19,
      crossOrigin: "anonymous",
    }).addTo(map);
  }, [mapReady, mapStyle]);

  // Atualiza Pins
  useEffect(() => {
    renderMarkersRef.current = renderMarkers;
    if (!mapReady) return;
    renderMarkers();
  }, [mapReady, renderMarkers]);

  // Atualiza Heatmap
  useEffect(() => {
    const map = mapRef.current;
    const heatLayer = heatLayerRef.current;
    if (!mapReady || !map || !heatLayer) return;

    if (!heatmapConfig?.enabled) {
      if (map.hasLayer(heatLayer)) {
        map.removeLayer(heatLayer);
      }
      return;
    }

    heatLayer.setHeatOptions({
      radius: heatmapConfig.radius ?? 24,
      blur: heatmapConfig.blur ?? 18,
      opacity: heatmapConfig.opacity ?? 0.78,
      gradientId: heatmapConfig.gradient || "thermal",
    });
    heatLayer.setPoints(heatmapPoints);

    if (!map.hasLayer(heatLayer)) {
      heatLayer.addTo(map);
    }
  }, [mapReady, heatmapPoints, heatmapConfig]);

  // Atualiza Rotas e Trajetos das Planilhas
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const routesLayer = routesLayerRef.current;
    if (!mapReady || !L || !map || !routesLayer) return;

    routesLayer.clearLayers();

    // 1. Trajetos das camadas de planilha
    for (const layer of pinLayers) {
      if (
        !layer.visible ||
        !layer.connectTrajectory ||
        !Array.isArray(layer.points) ||
        layer.points.length < 2
      ) {
        continue;
      }

      const coords = layer.points.map((p) => [p.latitude, p.longitude]);
      L.polyline(coords, {
        color: "#ffffff",
        weight: 5,
        opacity: 0.65,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routesLayer);

      const line = L.polyline(coords, {
        color: layer.color || "#2563eb",
        weight: 2.8,
        opacity: 0.92,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routesLayer);
      line.bindTooltip(`Trajeto: ${layer.name} (${coords.length} pts)`);
    }

    // 2. Rotas customizadas
    for (const route of routes) {
      if (!route.visible) continue;

      const coords =
        route.result?.coordinates?.length >= 2
          ? route.result.coordinates
          : (route.stops || [])
              .filter(
                (s) =>
                  s &&
                  typeof s.latitude === "number" &&
                  typeof s.longitude === "number"
              )
              .map((s) => [s.latitude, s.longitude]);

      if (coords.length >= 2) {
        const isDashed = Boolean(
          route.dashed ||
            route.mode === "straight_line" ||
            route.result?.fallback
        );
        const weight = Number(route.weight) || 4.5;

        L.polyline(coords, {
          color: theme === "dark" ? "#09090b" : "#ffffff",
          weight: weight + 3,
          opacity: 0.72,
          dashArray: isDashed ? "8 8" : undefined,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(routesLayer);

        const poly = L.polyline(coords, {
          color: route.color || "#2563eb",
          weight,
          opacity: 0.95,
          dashArray: isDashed ? "8 8" : undefined,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(routesLayer);
        poly.bindTooltip(route.name || "Rota");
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
          const letter = getStopLetter(idx);
          const marker = L.marker([stop.latitude, stop.longitude], {
            draggable: true,
            zIndexOffset: 1100 + idx,
            icon: L.divIcon({
              className: "monta-route-pin",
              html: buildRouteStopBadgeHtml(letter, route.color || "#2563eb"),
              iconSize: [32, 38],
              iconAnchor: [16, 37],
            }),
          });

          marker.bindTooltip(
            `${route.name} • ${letter}: ${stop.label || `Ponto ${letter}`}`,
            { direction: "top", offset: [0, -34] }
          );

          marker.on("dragend", (ev) => {
            const pos = ev.target.getLatLng();
            callbacksRef.current.onMoveRouteStop?.(route.id, idx, {
              latitude: pos.lat,
              longitude: pos.lng,
            });
          });

          marker.addTo(routesLayer);
        });
      }
    }
  }, [mapReady, pinLayers, routes, theme]);

  // Mantém a classe do container Leaflet estática para o React não sobrescrever classes adicionadas pelo L.map()
  return (
    <div
      className={cn(
        "relative h-full w-full bg-zinc-100 dark:bg-zinc-950",
        mapStyle === "auto" && theme === "dark" && "monta-auto-dark-tiles",
        cursorMode !== "navigate" && "mode-crosshair"
      )}
    >
      <div
        ref={containerRef}
        className="monta-leaflet-container h-full w-full relative z-0"
      />
    </div>
  );
}
