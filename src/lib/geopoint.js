import { GeoPoint } from "@/lib/firebase";

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === "";
}

export function parseCoordinateNumber(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : NaN;
  }
  const normalized = String(raw).trim().replace(",", ".");
  if (!normalized) return NaN;
  return Number(normalized);
}

/**
 * Converte { localizacao: { latitude, longitude } } ou latitude/longitude avulsos
 * em GeoPoint do Firestore (ou null quando ambos vazios).
 */
export function parseLocalizacaoGeoPoint(body) {
  const rawLoc = body?.localizacao;
  const rawLat =
    rawLoc && typeof rawLoc === "object" ? rawLoc.latitude : body?.latitude;
  const rawLng =
    rawLoc && typeof rawLoc === "object" ? rawLoc.longitude : body?.longitude;

  const latEmpty = isBlank(rawLat);
  const lngEmpty = isBlank(rawLng);

  if (latEmpty && lngEmpty) {
    return { ok: true, value: null };
  }

  if (latEmpty || lngEmpty) {
    return {
      ok: false,
      error:
        "Informe tanto a latitude quanto a longitude para registrar a localização.",
    };
  }

  const latitude = parseCoordinateNumber(rawLat);
  const longitude = parseCoordinateNumber(rawLng);

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      ok: false,
      error: "Latitude inválida. Utilize um valor entre -90 e 90.",
    };
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      ok: false,
      error: "Longitude inválida. Utilize um valor entre -180 e 180.",
    };
  }

  return { ok: true, value: new GeoPoint(latitude, longitude) };
}

export function serializeGeoPoint(geo) {
  if (!geo || typeof geo !== "object") return null;
  const lat =
    typeof geo.latitude === "number"
      ? geo.latitude
      : typeof geo._latitude === "number"
      ? geo._latitude
      : null;
  const lng =
    typeof geo.longitude === "number"
      ? geo.longitude
      : typeof geo._longitude === "number"
      ? geo._longitude
      : null;

  if (lat === null || lng === null) return null;
  return { latitude: lat, longitude: lng };
}
