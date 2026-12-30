import "server-only";
import { fetchCepBrasilApi } from "@/lib/cep";

const ROUTE_CACHE_TTL_MS = 15 * 60 * 1000;
const ROUTE_CACHE_MAX_ENTRIES = 300;
const MAX_WAYPOINTS = 25;
const routeCache = new Map();

const GEO_CACHE_TTL_MS = 10 * 60 * 1000;
const GEO_CACHE_MAX_ENTRIES = 300;
const geoCache = new Map();

export function parseCoord(val) {
  if (typeof val === "number") return Number.isFinite(val) ? val : NaN;
  if (typeof val === "string") {
    const num = Number(val.trim().replace(",", "."));
    return Number.isFinite(num) ? num : NaN;
  }
  return NaN;
}

export function isValidLatLng(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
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
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function translateManeuver(maneuver = {}) {
  const type = maneuver.type || "";
  const modifier = maneuver.modifier || "";

  const modMap = {
    left: "à esquerda",
    right: "à direita",
    "slight left": "levemente à esquerda",
    "slight right": "levemente à direita",
    "sharp left": "acentuadamente à esquerda",
    "sharp right": "acentuadamente à direita",
    straight: "em frente",
    uturn: "em retorno",
  };
  const modText = modMap[modifier] || "";

  switch (type) {
    case "depart":
      return "Partida do ponto";
    case "arrive":
      return "Chegada ao ponto";
    case "turn":
    case "new name":
    case "continue":
      return modText ? `Siga ${modText}` : "Siga em frente";
    case "merge":
      return modText ? `Incorpore ${modText}` : "Incorpore à via";
    case "on ramp":
    case "off ramp":
    case "fork":
      return modText ? `Pegue o acesso ${modText}` : "Siga pelo acesso";
    case "roundabout":
    case "rotary":
      return maneuver.exit
        ? `Na rotatória, pegue a ${maneuver.exit}ª saída`
        : "Entre na rotatória";
    case "end of road":
      return modText ? `Ao final da via, vire ${modText}` : "Ao final da via";
    default:
      return modText ? `Siga ${modText}` : "Prossiga pelo trajeto";
  }
}

export function extractWaypoints(body) {
  if (Array.isArray(body?.waypoints) && body.waypoints.length > 0) {
    return body.waypoints.map((pt) => ({
      lat: parseCoord(pt?.lat ?? pt?.latitude),
      lng: parseCoord(pt?.lng ?? pt?.longitude),
    }));
  }

  if (body?.origin || body?.destination) {
    return [
      {
        lat: parseCoord(body?.origin?.lat ?? body?.origin?.latitude),
        lng: parseCoord(body?.origin?.lng ?? body?.origin?.longitude),
      },
      {
        lat: parseCoord(
          body?.destination?.lat ?? body?.destination?.latitude
        ),
        lng: parseCoord(
          body?.destination?.lng ?? body?.destination?.longitude
        ),
      },
    ];
  }

  return [];
}

/**
 * Calcula rota rodoviária via OSRM com fallback para linha reta (Haversine).
 */
export async function computeDrivingRoute(
  waypoints,
  { maxWaypoints = MAX_WAYPOINTS, straightOnly = false, userAgent = "AESIR-GEO/1.0" } = {}
) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: "Informe pelo menos Origem (A) e um destino para calcular a rota.",
    };
  }

  if (waypoints.length > maxWaypoints) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: `Limite máximo de ${maxWaypoints} pontos por rota excedido.`,
    };
  }

  if (waypoints.some((pt) => !isValidLatLng(pt.lat, pt.lng))) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: "Existem coordenadas inválidas entre os pontos informados.",
    };
  }

  const straightLegs = [];
  let straightDistanceKm = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const segKm = haversineDistanceKm(a.lat, a.lng, b.lat, b.lng);
    straightDistanceKm += segKm;
    straightLegs.push({
      fromIndex: i,
      toIndex: i + 1,
      distanceKm: Number(segKm.toFixed(2)),
      durationSeconds: null,
    });
  }

  if (straightDistanceKm < 0.015) {
    return {
      ok: true,
      data: {
        mode: "driving",
        fallback: false,
        distanceKm: 0,
        straightDistanceKm: 0,
        durationSeconds: 0,
        coordinates: waypoints.map((w) => [w.lat, w.lng]),
        legs: straightLegs.map((leg) => ({
          ...leg,
          distanceKm: 0,
          durationSeconds: 0,
        })),
        steps: [
          {
            legIndex: 0,
            instruction: "Os pontos informados coincidem na mesma localização",
            street: "",
            distanceMeters: 0,
            durationSeconds: 0,
          },
        ],
        notice: null,
      },
    };
  }

  if (straightOnly) {
    return {
      ok: true,
      data: {
        mode: "straight_line",
        fallback: false,
        distanceKm: Number(straightDistanceKm.toFixed(2)),
        straightDistanceKm: Number(straightDistanceKm.toFixed(2)),
        durationSeconds: null,
        coordinates: waypoints.map((w) => [w.lat, w.lng]),
        legs: straightLegs,
        steps: [],
        notice: null,
      },
    };
  }

  const cacheKey = waypoints
    .map((pt) => `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`)
    .join("->");
  const now = Date.now();
  const cached = routeCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { ok: true, data: cached.payload };
  }
  if (cached) routeCache.delete(cacheKey);

  try {
    const coordQuery = waypoints.map((pt) => `${pt.lng},${pt.lat}`).join(";");
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordQuery}?overview=full&geometries=geojson&steps=true`;
    const response = await fetch(osrmUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": userAgent,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });

    const data = await response.json().catch(() => null);
    const route =
      response.ok && data?.code === "Ok" && Array.isArray(data?.routes)
        ? data.routes[0]
        : null;

    if (route && Array.isArray(route.geometry?.coordinates)) {
      // OSRM retorna GeoJSON [lng, lat]; Leaflet espera [lat, lng]
      const coordinates = route.geometry.coordinates
        .filter(
          (pt) =>
            Array.isArray(pt) &&
            pt.length >= 2 &&
            Number.isFinite(pt[0]) &&
            Number.isFinite(pt[1])
        )
        .map(([lng, lat]) => [lat, lng]);

      const rawLegs = Array.isArray(route.legs) ? route.legs : [];
      const legs = rawLegs.map((leg, legIdx) => ({
        fromIndex: legIdx,
        toIndex: legIdx + 1,
        distanceKm: Number(((leg?.distance || 0) / 1000).toFixed(2)),
        durationSeconds:
          typeof leg?.duration === "number" ? Math.round(leg.duration) : null,
      }));

      const steps = [];
      for (let legIdx = 0; legIdx < rawLegs.length; legIdx += 1) {
        const legSteps = Array.isArray(rawLegs[legIdx]?.steps)
          ? rawLegs[legIdx].steps
          : [];
        for (const step of legSteps) {
          if (steps.length >= 160) break;
          steps.push({
            legIndex: legIdx,
            instruction: translateManeuver(step?.maneuver),
            street: typeof step?.name === "string" ? step.name.trim() : "",
            distanceMeters:
              typeof step?.distance === "number"
                ? Math.round(step.distance)
                : 0,
            durationSeconds:
              typeof step?.duration === "number"
                ? Math.round(step.duration)
                : 0,
          });
        }
        if (steps.length >= 160) break;
      }

      const payload = {
        mode: "driving",
        fallback: false,
        distanceKm: Number(((route.distance || 0) / 1000).toFixed(2)),
        straightDistanceKm: Number(straightDistanceKm.toFixed(2)),
        durationSeconds:
          typeof route.duration === "number"
            ? Math.round(route.duration)
            : null,
        coordinates:
          coordinates.length >= 2
            ? coordinates
            : waypoints.map((w) => [w.lat, w.lng]),
        legs,
        steps,
        notice: null,
      };

      if (routeCache.size >= ROUTE_CACHE_MAX_ENTRIES) {
        for (const [k, v] of routeCache) {
          if (v.expiresAt <= now) routeCache.delete(k);
        }
        if (routeCache.size >= ROUTE_CACHE_MAX_ENTRIES) {
          routeCache.clear();
        }
      }
      routeCache.set(cacheKey, {
        payload,
        expiresAt: now + ROUTE_CACHE_TTL_MS,
      });

      return { ok: true, data: payload };
    }
  } catch (osrmErr) {
    console.warn("[GEO_ROTA_OSRM_FALLBACK]", osrmErr?.message || osrmErr);
  }

  return {
    ok: true,
    data: {
      mode: "straight_line",
      fallback: true,
      distanceKm: Number(straightDistanceKm.toFixed(2)),
      straightDistanceKm: Number(straightDistanceKm.toFixed(2)),
      durationSeconds: null,
      coordinates: waypoints.map((w) => [w.lat, w.lng]),
      legs: straightLegs,
      steps: [],
      notice:
        "Traçado rodoviário indisponível para este trecho; exibindo linha reta (Haversine).",
    },
  };
}

function tryParseCoordPair(raw) {
  if (typeof raw !== "string") return null;
  const match = raw
    .trim()
    .match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  if (!match) return null;

  const lat = Number(match[1].replace(",", "."));
  const lng = Number(match[2].replace(",", "."));
  if (!isValidLatLng(lat, lng)) return null;

  return { lat, lng };
}

async function searchNominatim(query, userAgent = "AESIR-GEO/1.0") {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("countrycodes", "br");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "6");
  url.searchParams.set("q", query);

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Accept: "application/json",
      "Accept-Language": "pt-BR",
      "User-Agent": userAgent,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) return [];
  const data = await response.json().catch(() => []);
  if (!Array.isArray(data)) return [];

  return data
    .map((item, idx) => {
      const lat = Number(item?.lat);
      const lng = Number(item?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

      const addr = item?.address || {};
      const city =
        addr.city || addr.town || addr.village || addr.municipality || "";
      const state = addr.state || "";
      const primary =
        item?.name ||
        [addr.road, addr.house_number].filter(Boolean).join(", ") ||
        city ||
        item?.display_name?.split(",")[0] ||
        "Localização";

      return {
        id: `nom-${item?.place_id ?? idx}`,
        label: primary,
        subtitle:
          item?.display_name || [city, state].filter(Boolean).join(" - "),
        latitude: lat,
        longitude: lng,
        source: "endereco",
      };
    })
    .filter(Boolean);
}

/**
 * Geocodifica coordenadas, CEP (BrasilAPI) ou endereço (Nominatim).
 */
export async function geocodeQuery(rawQuery, { userAgent = "AESIR-GEO/1.0" } = {}) {
  const q = (rawQuery || "").trim();
  if (q.length < 3) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_INPUT",
      error: "Digite pelo menos 3 caracteres, um CEP ou coordenadas.",
    };
  }

  const coordPair = tryParseCoordPair(q);
  if (coordPair) {
    return {
      ok: true,
      data: {
        resultados: [
          {
            id: `coords-${coordPair.lat.toFixed(6)}-${coordPair.lng.toFixed(6)}`,
            label: "Coordenadas exatas",
            subtitle: `${coordPair.lat.toFixed(6)}, ${coordPair.lng.toFixed(6)}`,
            latitude: coordPair.lat,
            longitude: coordPair.lng,
            source: "coordenadas",
          },
        ],
      },
    };
  }

  const cacheKey = q.toLowerCase();
  const now = Date.now();
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { ok: true, data: cached.payload };
  }
  if (cached) geoCache.delete(cacheKey);

  const digitsOnly = q.replace(/\D/g, "");
  const looksLikeCep = /^[\d\s.-]+$/.test(q) && digitsOnly.length === 8;

  let resultados = [];

  if (looksLikeCep) {
    const cepRes = await fetchCepBrasilApi(digitsOnly);
    if (cepRes.ok && cepRes.data) {
      const d = cepRes.data;
      const lat = Number(
        String(d.location?.coordinates?.latitude ?? "").replace(",", ".")
      );
      const lng = Number(
        String(d.location?.coordinates?.longitude ?? "").replace(",", ".")
      );

      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        !(lat === 0 && lng === 0)
      ) {
        resultados = [
          {
            id: `cep-${d.cep}`,
            label:
              [d.street, d.neighborhood].filter(Boolean).join(" • ") ||
              `CEP ${d.cep}`,
            subtitle: `${d.city} - ${d.state} (CEP ${d.cep})`,
            latitude: lat,
            longitude: lng,
            source: "cep",
          },
        ];
      } else {
        const fallbackQuery = [d.street, d.city, d.state, "Brasil"]
          .filter(Boolean)
          .join(", ");
        resultados = await searchNominatim(fallbackQuery, userAgent);
        if (resultados.length === 0 && d.city) {
          resultados = await searchNominatim(
            `${d.city}, ${d.state}, Brasil`,
            userAgent
          );
        }
      }
    }
  }

  if (resultados.length === 0) {
    resultados = await searchNominatim(q, userAgent);
  }

  const payload = { resultados };

  if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
    for (const [k, v] of geoCache) {
      if (v.expiresAt <= now) geoCache.delete(k);
    }
    if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
      geoCache.clear();
    }
  }
  geoCache.set(cacheKey, { payload, expiresAt: now + GEO_CACHE_TTL_MS });

  return { ok: true, data: payload };
}
