"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "./sgr-map.css";
import { useTheme } from "@/components/theme-provider";
import {
  CADASTROS_META,
  CADASTRO_ORDER,
  buildClusterHtml,
  buildPinSvgHtml,
  buildRouteMarkerHtml,
  formatTelefone,
  getCanvasMarkerStyle,
  getGoogleMapsPointUrl,
  getItemDisplaySubtitle,
  getItemDisplayTitle,
  getStopLetter,
  getStopRole,
} from "@/lib/sgr-cadastros";
import { formatRatingMedia } from "@/lib/agente-rating";
import {
  createSafeRadarSvgElement,
  createSafeStarsRowElement,
} from "@/lib/sgr-rating-dom";
import { cn } from "@/lib/utils";

const BRAZIL_CENTER = [-14.235, -51.925];
const BRAZIL_ZOOM = 4;
const MAX_INDIVIDUAL_DOM_MARKERS = 450;

const TILE_CONFIGS = {
  dark: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxNativeZoom: 19,
    maxZoom: 19,
  },
  light: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxNativeZoom: 19,
    maxZoom: 19,
  },
  osm: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxNativeZoom: 19,
    maxZoom: 19,
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxNativeZoom: 18,
    maxZoom: 19,
  },
};

function appendDetailRow(parent, label, value, { mono = false, onCopy } = {}) {
  if (!value) return;
  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.alignItems = "flex-start";
  row.style.justifyContent = "space-between";
  row.style.gap = "8px";
  row.style.fontSize = "11px";
  row.style.lineHeight = "1.35";

  const textWrap = document.createElement("div");
  textWrap.style.minWidth = "0";
  textWrap.style.flex = "1";

  const labelEl = document.createElement("span");
  labelEl.textContent = `${label}: `;
  labelEl.style.opacity = "0.65";
  labelEl.style.fontWeight = "600";
  textWrap.appendChild(labelEl);

  const valEl = document.createElement("span");
  valEl.textContent = value;
  valEl.style.wordBreak = "break-word";
  if (mono) {
    valEl.style.fontFamily = "monospace";
  }
  textWrap.appendChild(valEl);

  row.appendChild(textWrap);

  if (onCopy) {
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.textContent = "Copiar";
    copyBtn.style.fontSize = "10px";
    copyBtn.style.fontWeight = "600";
    copyBtn.style.padding = "1px 6px";
    copyBtn.style.borderRadius = "5px";
    copyBtn.style.border = "1px solid rgba(128,128,128,0.28)";
    copyBtn.style.background = "rgba(128,128,128,0.1)";
    copyBtn.style.cursor = "pointer";
    copyBtn.style.flexShrink = "0";
    copyBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onCopy(label, value);
    });
    row.appendChild(copyBtn);
  }

  parent.appendChild(row);
}

function createSafePopupElement(
  item,
  { onSetOrigin, onSetDestination, onAddWaypoint, onCopy }
) {
  const meta = CADASTROS_META[item.fonte] || CADASTROS_META.agentes_aesir;

  const root = document.createElement("div");
  root.style.minWidth = "250px";
  root.style.maxWidth = "300px";
  root.style.display = "flex";
  root.style.flexDirection = "column";
  root.style.gap = "8px";
  root.style.padding = "2px";

  // Badges do cadastro e status/tipo
  const badgeRow = document.createElement("div");
  badgeRow.style.display = "flex";
  badgeRow.style.alignItems = "center";
  badgeRow.style.justifyContent = "space-between";
  badgeRow.style.flexWrap = "wrap";
  badgeRow.style.gap = "6px";

  const badge = document.createElement("span");
  badge.textContent = meta.shortLabel;
  badge.style.display = "inline-flex";
  badge.style.alignItems = "center";
  badge.style.fontSize = "10px";
  badge.style.fontWeight = "700";
  badge.style.textTransform = "uppercase";
  badge.style.letterSpacing = "0.04em";
  badge.style.padding = "2px 7px";
  badge.style.borderRadius = "9999px";
  badge.style.backgroundColor = `${meta.color}22`;
  badge.style.color = meta.color;
  badge.style.border = `1px solid ${meta.color}55`;
  badgeRow.appendChild(badge);

  if (item.fonte === "agentes_aesir" || item.fonte === "agentes_sci2") {
    const rightBadges = document.createElement("div");
    rightBadges.style.display = "flex";
    rightBadges.style.alignItems = "center";
    rightBadges.style.gap = "4px";

    if (item.fonte === "agentes_sci2" && item.usuGuincho) {
      const guinchoEl = document.createElement("span");
      guinchoEl.textContent = "Guincho";
      guinchoEl.style.fontSize = "10px";
      guinchoEl.style.fontWeight = "700";
      guinchoEl.style.color = "#f59e0b";
      rightBadges.appendChild(guinchoEl);
    }

    const status = document.createElement("span");
    const isAtivo = item.ativo !== false;
    status.textContent = isAtivo
      ? "Ativo"
      : item.fonte === "agentes_aesir"
      ? "Desabilitado"
      : "Inativo";
    status.style.fontSize = "10px";
    status.style.fontWeight = "700";
    status.style.color = isAtivo ? "#10b981" : "#ef4444";
    rightBadges.appendChild(status);

    badgeRow.appendChild(rightBadges);
  } else if (item.tipo || item.status) {
    const tag = document.createElement("span");
    tag.textContent = [item.tipo, item.status].filter(Boolean).join(" • ");
    tag.style.fontSize = "10px";
    tag.style.fontWeight = "600";
    tag.style.opacity = "0.75";
    badgeRow.appendChild(tag);
  }

  root.appendChild(badgeRow);

  // Título e subtítulo
  const titleEl = document.createElement("div");
  titleEl.textContent = getItemDisplayTitle(item);
  titleEl.style.fontSize = "13.5px";
  titleEl.style.fontWeight = "700";
  titleEl.style.lineHeight = "1.25";
  root.appendChild(titleEl);

  const subText = getItemDisplaySubtitle(item);
  if (subText) {
    const subEl = document.createElement("div");
    subEl.textContent = subText;
    subEl.style.fontSize = "11px";
    subEl.style.opacity = "0.75";
    root.appendChild(subEl);
  }

  // Bloco de Rating (Estrelas 0,5 + Gráfico de Radar) para agentes AESIR
  if (item.fonte === "agentes_aesir") {
    const ratingBox = document.createElement("div");
    ratingBox.style.display = "flex";
    ratingBox.style.flexDirection = "column";
    ratingBox.style.gap = "6px";
    ratingBox.style.padding = "7px 8px";
    ratingBox.style.borderRadius = "8px";
    ratingBox.style.border = "1px solid rgba(245,158,11,0.35)";
    ratingBox.style.background = "rgba(245,158,11,0.06)";

    const ratingHeader = document.createElement("div");
    ratingHeader.style.display = "flex";
    ratingHeader.style.alignItems = "center";
    ratingHeader.style.justifyContent = "space-between";
    ratingHeader.style.gap = "6px";

    const ratingTitle = document.createElement("span");
    ratingTitle.textContent = "Rating";
    ratingTitle.style.fontSize = "10px";
    ratingTitle.style.fontWeight = "700";
    ratingTitle.style.textTransform = "uppercase";
    ratingTitle.style.letterSpacing = "0.04em";
    ratingTitle.style.color = "#d97706";
    ratingHeader.appendChild(ratingTitle);

    ratingHeader.appendChild(
      createSafeStarsRowElement(
        item.rating?.estrelas,
        item.rating?.media,
        item.rating?.quantidade,
        { size: 13 }
      )
    );
    ratingBox.appendChild(ratingHeader);

    const porUen = Array.isArray(item.rating?.porUen)
      ? item.rating.porUen.filter((u) => u && u.quantidade > 0)
      : [];

    if (porUen.length > 0) {
      const radarHost = document.createElement("div");
      radarHost.style.width = "100%";

      const renderUenRadar = (uenEntry) => {
        radarHost.innerHTML = "";
        const subMeta = document.createElement("div");
        subMeta.textContent = `UEN ${uenEntry.uenNome} • ${formatRatingMedia(
          uenEntry.media,
          1
        )} (${uenEntry.quantidade})`;
        subMeta.style.fontSize = "10px";
        subMeta.style.fontWeight = "600";
        subMeta.style.textAlign = "center";
        subMeta.style.opacity = "0.78";
        subMeta.style.marginBottom = "2px";
        radarHost.appendChild(subMeta);
        radarHost.appendChild(
          createSafeRadarSvgElement(uenEntry.eixos, { width: 256, height: 185 })
        );
      };

      if (porUen.length > 1) {
        const tabsRow = document.createElement("div");
        tabsRow.style.display = "flex";
        tabsRow.style.flexWrap = "wrap";
        tabsRow.style.gap = "4px";

        const buttons = [];
        porUen.forEach((uenEntry, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = uenEntry.uenNome;
          btn.style.fontSize = "9.5px";
          btn.style.fontWeight = "700";
          btn.style.padding = "2px 7px";
          btn.style.borderRadius = "9999px";
          btn.style.cursor = "pointer";
          btn.style.border = "1px solid rgba(245,158,11,0.4)";

          const applyActiveStyle = (active) => {
            btn.style.background = active
              ? "#f59e0b"
              : "rgba(128,128,128,0.08)";
            btn.style.color = active ? "#ffffff" : "inherit";
          };
          applyActiveStyle(idx === 0);

          btn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            buttons.forEach((fn, bIdx) => fn(bIdx === idx));
            renderUenRadar(uenEntry);
          });
          buttons.push(applyActiveStyle);
          tabsRow.appendChild(btn);
        });

        ratingBox.appendChild(tabsRow);
      }

      renderUenRadar(porUen[0]);
      ratingBox.appendChild(radarHost);
    }

    root.appendChild(ratingBox);
  }

  // Bloco de informações detalhadas por tipo de cadastro
  const detailsBox = document.createElement("div");
  detailsBox.style.display = "flex";
  detailsBox.style.flexDirection = "column";
  detailsBox.style.gap = "4px";
  detailsBox.style.padding = "7px 8px";
  detailsBox.style.borderRadius = "8px";
  detailsBox.style.border = "1px solid rgba(128,128,128,0.22)";
  detailsBox.style.background = "rgba(128,128,128,0.06)";

  if (item.fonte === "agentes_aesir") {
    appendDetailRow(detailsBox, "Grupo", item.nomeGrupo);
    if (item.telefone) {
      appendDetailRow(detailsBox, "Telefone", formatTelefone(item.telefone), {
        mono: true,
        onCopy: () => onCopy?.("Telefone", String(item.telefone)),
      });
    }
    appendDetailRow(detailsBox, "PIX", item.chavePix, { onCopy });
    appendDetailRow(
      detailsBox,
      "Localidade",
      [item.cidade, item.uf, item.pais].filter(Boolean).join(" • ")
    );
    appendDetailRow(detailsBox, "Obs.", item.observacoes);
  } else if (item.fonte === "agentes_sci2") {
    appendDetailRow(
      detailsBox,
      "ID SCI2",
      item.value !== null && item.value !== undefined ? String(item.value) : "",
      { mono: true }
    );
    appendDetailRow(
      detailsBox,
      "Classificação",
      item.usuGuincho ? "Guincho" : item.usuAgente ? "Agente" : "Externo"
    );
  } else {
    appendDetailRow(detailsBox, "Detentora", item.detentora);
    appendDetailRow(detailsBox, "Âncora", item.ancora);
    appendDetailRow(detailsBox, "Armário", item.armario, { mono: true });
    appendDetailRow(detailsBox, "MSAN", item.msan, { mono: true });
    if (item.extras?.estrutura) {
      appendDetailRow(
        detailsBox,
        "Estrutura",
        `${item.extras.estrutura}${item.extras.altura ? ` (${item.extras.altura}m)` : ""}`
      );
    }
    appendDetailRow(detailsBox, "Chaves", item.extras?.chaves);
    appendDetailRow(detailsBox, "Endereço", item.endereco);
    appendDetailRow(detailsBox, "CEP", item.cep, { mono: true });
  }

  const coordValue = `${item.latitude.toFixed(6)}, ${item.longitude.toFixed(6)}`;
  appendDetailRow(detailsBox, "Coords", coordValue, {
    mono: true,
    onCopy: () => onCopy?.("Coordenadas", `${item.latitude}, ${item.longitude}`),
  });

  root.appendChild(detailsBox);

  // Links e ações de rota
  const actions = document.createElement("div");
  actions.style.display = "grid";
  actions.style.gridTemplateColumns = "1fr 1fr";
  actions.style.gap = "6px";

  const makeBtn = (label, bgColor, textColor, handler) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.style.fontSize = "11px";
    btn.style.fontWeight = "600";
    btn.style.padding = "5px 8px";
    btn.style.borderRadius = "8px";
    btn.style.border = "1px solid rgba(128,128,128,0.28)";
    btn.style.backgroundColor = bgColor;
    btn.style.color = textColor;
    btn.style.cursor = "pointer";
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      handler();
    });
    return btn;
  };

  actions.appendChild(
    makeBtn("Origem (A)", "rgba(22,163,74,0.14)", "#16a34a", () =>
      onSetOrigin?.(item)
    )
  );
  actions.appendChild(
    makeBtn("Destino Final", "rgba(225,29,72,0.14)", "#e11d48", () =>
      onSetDestination?.(item)
    )
  );
  root.appendChild(actions);

  const addStopBtn = makeBtn(
    "+ Adicionar como parada na rota",
    "rgba(217,119,6,0.14)",
    "#d97706",
    () => onAddWaypoint?.(item)
  );
  addStopBtn.style.width = "100%";
  root.appendChild(addStopBtn);

  const mapsUrl = getGoogleMapsPointUrl(item.latitude, item.longitude);
  if (mapsUrl) {
    const link = document.createElement("a");
    link.href = mapsUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Abrir localização no Google Maps ↗";
    link.style.display = "block";
    link.style.textAlign = "center";
    link.style.fontSize = "11px";
    link.style.fontWeight = "600";
    link.style.padding = "4px 8px";
    link.style.borderRadius = "7px";
    link.style.border = "1px solid rgba(128,128,128,0.22)";
    link.style.textDecoration = "none";
    link.style.color = "inherit";
    link.style.opacity = "0.85";
    root.appendChild(link);
  }

  return root;
}

export function SgrMapCanvas({
  layersByCadastro,
  activeCadastros,
  clusteringEnabled = true,
  mapStyle = "auto",
  routeStops = [],
  routeResult = null,
  fitRequest = 0,
  onMapContextMenu,
  onCloseContextMenu,
  onMoveStop,
  onSetOriginFromItem,
  onSetDestinationFromItem,
  onAddWaypointFromItem,
  onCopyText,
  onCanvasModeNotice,
}) {
  const { theme } = useTheme();
  const containerRef = useRef(null);
  const leafletRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const currentTileUrlRef = useRef("");
  const markersLayerRef = useRef(null);
  const canvasRendererRef = useRef(null);
  const routeLayerRef = useRef(null);

  const [mapReady, setMapReady] = useState(false);

  const stateRef = useRef({
    onMapContextMenu,
    onCloseContextMenu,
    onMoveStop,
  });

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

    let usingCanvasFallback = false;
    const coordSeen = new Map();

    for (const cadastroId of CADASTRO_ORDER) {
      if (!activeCadastros[cadastroId]) continue;
      const items = layersByCadastro[cadastroId] || [];
      if (items.length === 0) continue;

      const visible = [];
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        if (
          it.latitude >= south &&
          it.latitude <= north &&
          it.longitude >= west &&
          it.longitude <= east
        ) {
          visible.push(it);
        }
      }

      if (visible.length === 0) continue;

      // Clustering espacial por grade (separado por cadastro para manter identidades visuais)
      if (clusteringEnabled && zoom < 15) {
        const cellSizePx = 56;
        const degPerPx = 360 / (256 * Math.pow(2, zoom));
        const stepLng = degPerPx * cellSizePx;
        const clampedLat = Math.max(-85, Math.min(85, map.getCenter().lat));
        const stepLat = Math.max(
          0.0001,
          stepLng * Math.cos((clampedLat * Math.PI) / 180)
        );

        const buckets = new Map();
        for (let i = 0; i < visible.length; i += 1) {
          const it = visible[i];
          const gx = Math.floor(it.longitude / stepLng);
          const gy = Math.floor(it.latitude / stepLat);
          const key = `${gy}:${gx}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { sumLat: 0, sumLng: 0, items: [] };
            buckets.set(key, bucket);
          }
          bucket.sumLat += it.latitude;
          bucket.sumLng += it.longitude;
          bucket.items.push(it);
        }

        for (const bucket of buckets.values()) {
          if (bucket.items.length === 1) {
            const single = bucket.items[0];
            const icon = L.divIcon({
              className: "sgr-pin-icon",
              html: buildPinSvgHtml(single, false),
              iconSize: [30, 32],
              iconAnchor: [15, 16],
            });
            const marker = L.marker([single.latitude, single.longitude], {
              icon,
              zIndexOffset: 100,
            });
            marker.bindTooltip(
              single.fonte === "agentes_aesir" && single.rating?.quantidade > 0
                ? `${getItemDisplayTitle(single)} • ★ ${formatRatingMedia(
                    single.rating.media,
                    1
                  )} (${single.rating.quantidade})`
                : getItemDisplayTitle(single),
              {
                direction: "top",
                offset: [0, -12],
              }
            );
            marker.on("contextmenu", (ev) => {
              L.DomEvent.stopPropagation(ev);
              L.DomEvent.preventDefault(ev);
              const sz = map.getSize();
              stateRef.current.onMapContextMenu?.({
                latitude: single.latitude,
                longitude: single.longitude,
                x: ev.containerPoint.x,
                y: ev.containerPoint.y,
                width: sz.x,
                height: sz.y,
                item: single,
              });
            });
            marker.bindPopup(
              () =>
                createSafePopupElement(single, {
                  onSetOrigin: (it) => {
                    marker.closePopup();
                    onSetOriginFromItem?.(it);
                  },
                  onSetDestination: (it) => {
                    marker.closePopup();
                    onSetDestinationFromItem?.(it);
                  },
                  onAddWaypoint: (it) => {
                    marker.closePopup();
                    onAddWaypointFromItem?.(it);
                  },
                  onCopy: onCopyText,
                }),
              { maxWidth: 320 }
            );
            marker.addTo(markersLayer);
          } else {
            const count = bucket.items.length;
            const cLat = bucket.sumLat / count;
            const cLng = bucket.sumLng / count;
            const meta = CADASTROS_META[cadastroId];
            const size = count >= 500 ? 40 : count >= 50 ? 36 : 32;

            const clusterIcon = L.divIcon({
              className: "sgr-cluster-icon",
              html: buildClusterHtml(cadastroId, count),
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
            });

            const clusterMarker = L.marker([cLat, cLng], {
              icon: clusterIcon,
              zIndexOffset: 50,
            });

            clusterMarker.bindTooltip(
              `${meta.shortLabel}: ${count.toLocaleString("pt-BR")} registro(s)`,
              { direction: "top", offset: [0, -14] }
            );

            clusterMarker.on("click", () => {
              const lats = bucket.items.map((x) => x.latitude);
              const lngs = bucket.items.map((x) => x.longitude);
              const b = L.latLngBounds(
                [Math.min(...lats), Math.min(...lngs)],
                [Math.max(...lats), Math.max(...lngs)]
              );
              if (b.isValid()) {
                const spanLat = b.getNorth() - b.getSouth();
                const spanLng = b.getEast() - b.getWest();
                if (spanLat < 0.0005 && spanLng < 0.0005) {
                  map.flyTo([cLat, cLng], Math.max(zoom + 3, 15), {
                    duration: 0.45,
                  });
                } else {
                  map.fitBounds(b.pad(0.2), {
                    maxZoom: 16,
                    duration: 0.45,
                  });
                }
              }
            });

            clusterMarker.addTo(markersLayer);
          }
        }
        continue;
      }

      // Sem clustering (ou zoom >= 15): usa Canvas de alta performance se > 450 pontos visíveis
      if (visible.length > MAX_INDIVIDUAL_DOM_MARKERS) {
        usingCanvasFallback = true;
        const renderer = canvasRendererRef.current;

        for (let i = 0; i < visible.length; i += 1) {
          const it = visible[i];
          const style = getCanvasMarkerStyle(it);
          const cm = L.circleMarker([it.latitude, it.longitude], {
            ...style,
            renderer,
          });
          cm.bindTooltip(
            it.fonte === "agentes_aesir" && it.rating?.quantidade > 0
              ? `${getItemDisplayTitle(it)} • ★ ${formatRatingMedia(
                  it.rating.media,
                  1
                )} (${it.rating.quantidade})`
              : getItemDisplayTitle(it),
            {
              direction: "top",
              offset: [0, -8],
            }
          );
          cm.on("contextmenu", (ev) => {
            L.DomEvent.stopPropagation(ev);
            L.DomEvent.preventDefault(ev);
            const sz = map.getSize();
            stateRef.current.onMapContextMenu?.({
              latitude: it.latitude,
              longitude: it.longitude,
              x: ev.containerPoint.x,
              y: ev.containerPoint.y,
              width: sz.x,
              height: sz.y,
              item: it,
            });
          });
          cm.bindPopup(
            () =>
              createSafePopupElement(it, {
                onSetOrigin: (item) => {
                  cm.closePopup();
                  onSetOriginFromItem?.(item);
                },
                onSetDestination: (item) => {
                  cm.closePopup();
                  onSetDestinationFromItem?.(item);
                },
                onAddWaypoint: (item) => {
                  cm.closePopup();
                  onAddWaypointFromItem?.(item);
                },
                onCopy: onCopyText,
              }),
            { maxWidth: 320 }
          );
          cm.addTo(markersLayer);
        }
        continue;
      }

      // Pins individuais vetoriais (<= 450 pontos visíveis)
      for (let i = 0; i < visible.length; i += 1) {
        const it = visible[i];
        const coordKey = `${it.latitude.toFixed(5)},${it.longitude.toFixed(5)}`;
        const dupIndex = coordSeen.get(coordKey) || 0;
        coordSeen.set(coordKey, dupIndex + 1);

        let plotLat = it.latitude;
        let plotLng = it.longitude;
        if (dupIndex > 0 && zoom >= 14) {
          const angle = dupIndex * 2.39996;
          const radius = 0.000085 * Math.ceil(dupIndex / 4);
          plotLat += Math.sin(angle) * radius;
          plotLng += Math.cos(angle) * radius;
        }

        const icon = L.divIcon({
          className: "sgr-pin-icon",
          html: buildPinSvgHtml(it, false),
          iconSize: [30, 32],
          iconAnchor: [15, 16],
        });

        const marker = L.marker([plotLat, plotLng], {
          icon,
          zIndexOffset: 100,
        });
        marker.bindTooltip(
          it.fonte === "agentes_aesir" && it.rating?.quantidade > 0
            ? `${getItemDisplayTitle(it)} • ★ ${formatRatingMedia(
                it.rating.media,
                1
              )} (${it.rating.quantidade})`
            : getItemDisplayTitle(it),
          {
            direction: "top",
            offset: [0, -12],
          }
        );
        marker.on("contextmenu", (ev) => {
          L.DomEvent.stopPropagation(ev);
          L.DomEvent.preventDefault(ev);
          const sz = map.getSize();
          stateRef.current.onMapContextMenu?.({
            latitude: it.latitude,
            longitude: it.longitude,
            x: ev.containerPoint.x,
            y: ev.containerPoint.y,
            width: sz.x,
            height: sz.y,
            item: it,
          });
        });
        marker.bindPopup(
          () =>
            createSafePopupElement(it, {
              onSetOrigin: (item) => {
                marker.closePopup();
                onSetOriginFromItem?.(item);
              },
              onSetDestination: (item) => {
                marker.closePopup();
                onSetDestinationFromItem?.(item);
              },
              onAddWaypoint: (item) => {
                marker.closePopup();
                onAddWaypointFromItem?.(item);
              },
              onCopy: onCopyText,
            }),
          { maxWidth: 320 }
        );
        marker.addTo(markersLayer);
      }
    }

    onCanvasModeNotice?.(usingCanvasFallback);
  }, [
    layersByCadastro,
    activeCadastros,
    clusteringEnabled,
    onSetOriginFromItem,
    onSetDestinationFromItem,
    onAddWaypointFromItem,
    onCopyText,
    onCanvasModeNotice,
  ]);

  useEffect(() => {
    stateRef.current = {
      onMapContextMenu,
      onCloseContextMenu,
      onMoveStop,
    };
  }, [onMapContextMenu, onCloseContextMenu, onMoveStop]);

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

      const renderer = L.canvas({ padding: 0.5 });
      canvasRendererRef.current = renderer;

      const markersLayer = L.layerGroup().addTo(map);
      markersLayerRef.current = markersLayer;

      const routeLayer = L.layerGroup().addTo(map);
      routeLayerRef.current = routeLayer;

      map.on("moveend zoomend", () => {
        renderMarkersRef.current();
      });

      map.on("contextmenu", (e) => {
        L.DomEvent.preventDefault(e);
        const sz = map.getSize();
        stateRef.current.onMapContextMenu?.({
          latitude: e.latlng.lat,
          longitude: e.latlng.lng,
          x: e.containerPoint.x,
          y: e.containerPoint.y,
          width: sz.x,
          height: sz.y,
          item: null,
        });
      });

      map.on("click movestart zoomstart", () => {
        stateRef.current.onCloseContextMenu?.();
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
      currentTileUrlRef.current = "";
      markersLayerRef.current = null;
      routeLayerRef.current = null;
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

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map) return;

    const effectiveStyle =
      mapStyle === "auto" ? (theme === "dark" ? "dark" : "light") : mapStyle;
    const tileCfg = TILE_CONFIGS[effectiveStyle] || TILE_CONFIGS.dark;

    if (currentTileUrlRef.current === tileCfg.url && tileLayerRef.current) {
      return;
    }

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    currentTileUrlRef.current = tileCfg.url;
    tileLayerRef.current = L.tileLayer(tileCfg.url, {
      attribution: tileCfg.attribution,
      maxNativeZoom: tileCfg.maxNativeZoom ?? 19,
      maxZoom: tileCfg.maxZoom ?? 19,
    }).addTo(map);
  }, [mapReady, mapStyle, theme]);

  useEffect(() => {
    renderMarkersRef.current = renderMarkers;
    if (!mapReady) return;
    renderMarkers();
  }, [mapReady, renderMarkers]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!mapReady || !L || !map || fitRequest === 0) return;

    const points = [];
    for (const cadastroId of CADASTRO_ORDER) {
      if (!activeCadastros[cadastroId]) continue;
      const items = layersByCadastro[cadastroId] || [];
      for (const it of items) {
        if (!it.foraDoBrasil) {
          points.push([it.latitude, it.longitude]);
        }
      }
    }

    if (points.length === 0) return;
    const bounds = L.latLngBounds(points);
    if (bounds.isValid()) {
      map.fitBounds(bounds.pad(0.12), { maxZoom: 14, duration: 0.5 });
    }
  }, [fitRequest, mapReady, activeCadastros, layersByCadastro]);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    if (!mapReady || !L || !map || !routeLayer) return;

    routeLayer.clearLayers();

    if (
      routeResult &&
      Array.isArray(routeResult.coordinates) &&
      routeResult.coordinates.length >= 2
    ) {
      const isFallback = Boolean(routeResult.fallback);

      L.polyline(routeResult.coordinates, {
        color: isFallback ? "#78350f" : "#0f172a",
        weight: isFallback ? 6 : 8,
        opacity: 0.55,
        dashArray: isFallback ? "8 8" : undefined,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeLayer);

      const routeLine = L.polyline(routeResult.coordinates, {
        color: isFallback ? "#f59e0b" : "#3b82f6",
        weight: isFallback ? 3.5 : 5,
        opacity: 0.95,
        dashArray: isFallback ? "8 8" : undefined,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(routeLayer);

      if (routeLine.getBounds().isValid()) {
        map.fitBounds(routeLine.getBounds().pad(0.18), {
          maxZoom: 15,
          duration: 0.55,
        });
      }
    }

    const totalSlots = Array.isArray(routeStops) ? routeStops.length : 0;
    const filledPoints = [];

    if (Array.isArray(routeStops)) {
      routeStops.forEach((stop, index) => {
        if (
          !stop ||
          typeof stop.latitude !== "number" ||
          typeof stop.longitude !== "number"
        ) {
          return;
        }

        const letter = getStopLetter(index);
        const role = getStopRole(index, totalSlots);
        const roleLabel =
          role === "origin"
            ? "Origem"
            : role === "destination"
            ? "Destino"
            : "Parada";

        filledPoints.push([stop.latitude, stop.longitude]);

        const marker = L.marker([stop.latitude, stop.longitude], {
          draggable: true,
          zIndexOffset: 1200 + index,
          icon: L.divIcon({
            className: "sgr-route-pin",
            html: buildRouteMarkerHtml(letter, role),
            iconSize: [36, 42],
            iconAnchor: [18, 40],
          }),
        });

        marker.bindTooltip(
          `${roleLabel} (${letter}): ${stop.label || `Ponto ${letter}`}`,
          {
            direction: "top",
            offset: [0, -34],
          }
        );

        marker.on("dragend", (ev) => {
          const pos = ev.target.getLatLng();
          stateRef.current.onMoveStop?.(index, {
            latitude: pos.lat,
            longitude: pos.lng,
          });
        });

        marker.addTo(routeLayer);
      });
    }

    if (filledPoints.length >= 2 && !routeResult) {
      const b = L.latLngBounds(filledPoints);
      if (b.isValid()) {
        map.fitBounds(b.pad(0.25), { maxZoom: 14, duration: 0.45 });
      }
    }
  }, [mapReady, routeStops, routeResult]);

  // Mantém a classe do container Leaflet estática para o React não sobrescrever classes adicionadas pelo L.map()
  return (
    <div
      className={cn(
        "relative h-full w-full bg-zinc-100 dark:bg-zinc-950",
        mapStyle === "auto" && theme === "dark" && "sgr-auto-dark-tiles"
      )}
    >
      <div
        ref={containerRef}
        className="sgr-leaflet-container h-full w-full relative z-0"
      />
    </div>
  );
}
