import "server-only";
import fs from "node:fs";
import path from "node:path";
import { BRASIL_UFS } from "@/constants/brasil-ufs";

export const SGR_SITE_FONTES = {
  isystems: {
    id: "isystems",
    label: "I-Systems (TIM)",
    file: "sites-i-systems.json",
  },
  ihs: {
    id: "ihs",
    label: "IHS Towers (Vertis)",
    file: "sites-ihs-towers.json",
  },
  sba: {
    id: "sba",
    label: "SBA Towers",
    file: "sites-sba.json",
  },
};

const NOME_ESTADO_TO_UF = new Map(
  BRASIL_UFS.map((u) => [
    u.nome
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, ""),
    u.sigla,
  ])
);
const SIGLA_UF_SET = new Set(BRASIL_UFS.map((u) => u.sigla));

function resolveUf(raw) {
  if (!raw || typeof raw !== "string") return "";
  const clean = raw.trim();
  const upper = clean.toUpperCase();
  if (SIGLA_UF_SET.has(upper)) return upper;

  const norm = clean
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return NOME_ESTADO_TO_UF.get(norm) || "";
}

function extractUfCidadeFromEndereco(endereco) {
  if (!endereco || typeof endereco !== "string") {
    return { uf: "", cidade: "" };
  }
  const cleaned = endereco.replace(/[,.\s]+$/, "");
  const match = cleaned.match(/\s-\s([^-\n]+?)\s-\s([A-Za-z]{2})$/);
  if (match) {
    const uf = resolveUf(match[2]);
    if (uf) {
      return { cidade: match[1].trim(), uf };
    }
  }
  return { uf: "", cidade: "" };
}

function parseScalarCoord(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseDmsPair(raw) {
  if (typeof raw !== "string") return null;
  const match = raw.match(
    /^\s*(\d+(?:[.,]\d+)?)\s*°\s*(\d+(?:[.,]\d+)?)\s*'\s*(\d+(?:[.,]\d+)?)\s*"\s*([NS])\s+(\d+(?:[.,]\d+)?)\s*°\s*(\d+(?:[.,]\d+)?)\s*'\s*(\d+(?:[.,]\d+)?)\s*"\s*([EW])\s*$/i
  );
  if (!match) return null;

  const latDeg = Number(match[1].replace(",", "."));
  const latMin = Number(match[2].replace(",", "."));
  const latSec = Number(match[3].replace(",", "."));
  const latDir = match[4].toUpperCase();

  const lngDeg = Number(match[5].replace(",", "."));
  const lngMin = Number(match[6].replace(",", "."));
  const lngSec = Number(match[7].replace(",", "."));
  const lngDir = match[8].toUpperCase();

  if (
    !Number.isFinite(latDeg) ||
    !Number.isFinite(latMin) ||
    !Number.isFinite(latSec) ||
    !Number.isFinite(lngDeg) ||
    !Number.isFinite(lngMin) ||
    !Number.isFinite(lngSec)
  ) {
    return null;
  }

  let lat = latDeg + latMin / 60 + latSec / 3600;
  let lng = lngDeg + lngMin / 60 + lngSec / 3600;
  if (latDir === "S") lat = -lat;
  if (lngDir === "W") lng = -lng;

  return { lat, lng };
}

function parseSiteCoords(rawLat, rawLng) {
  let lat = parseScalarCoord(rawLat);
  let lng = parseScalarCoord(rawLng);

  if ((lat === null || lng === null) && typeof rawLat === "string") {
    const dms = parseDmsPair(rawLat);
    if (dms) {
      lat = dms.lat;
      lng = dms.lng;
    }
  }

  if (
    lat === null ||
    lng === null ||
    (lat === 0 && lng === 0) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return { latitude: null, longitude: null, foraDoBrasil: false };
  }

  const foraDoBrasil = lat > 6 || lat < -36 || lng > -30 || lng < -76;
  return { latitude: lat, longitude: lng, foraDoBrasil };
}

function normalizeISystems(rawList) {
  return rawList.map((item, idx) => {
    const armario = String(item?.["ARMÁRIO"] ?? "").trim();
    const msan = String(item?.["DSLAN 1"] ?? "").trim();
    const endereco = String(item?.["Endereço"] ?? "").trim();
    const { uf, cidade } = extractUfCidadeFromEndereco(endereco);
    const coords = parseSiteCoords(item?.["Lat"], item?.["Long"]);

    return {
      id: `isystems:${idx}`,
      fonte: "isystems",
      fonteLabel: SGR_SITE_FONTES.isystems.label,
      codigo: armario || msan || `ISYS-${idx + 1}`,
      nome: armario || msan || `Site I-Systems #${idx + 1}`,
      armario,
      msan,
      tipo: String(item?.["Rede"] ?? "").trim(),
      status: "",
      detentora: String(item?.["Detentora"] ?? "").trim(),
      ancora: "TIM",
      regiao: "",
      uf,
      cidade,
      endereco,
      cep: "",
      latitude: coords.latitude,
      longitude: coords.longitude,
      foraDoBrasil: coords.foraDoBrasil,
      extras: null,
    };
  });
}

function normalizeIhs(rawList) {
  return rawList.map((item, idx) => {
    const codigo = String(item?.["Código"] ?? "").trim();
    const nome = String(item?.["Nome"] ?? "").trim();
    const uf = resolveUf(String(item?.["Estado2"] ?? ""));
    const coords = parseSiteCoords(item?.["Latitude"], item?.["Longitude"]);
    const regiao = String(item?.["Região"] ?? "").trim();

    return {
      id: `ihs:${idx}`,
      fonte: "ihs",
      fonteLabel: SGR_SITE_FONTES.ihs.label,
      codigo: codigo || nome || `IHS-${idx + 1}`,
      nome: nome || codigo || `Site IHS #${idx + 1}`,
      armario: "",
      msan: "",
      tipo: String(item?.["Tipo de Site"] ?? "").trim(),
      status: String(item?.["Estado"] ?? "").trim(),
      detentora: String(item?.["Propietario"] ?? "").trim(),
      ancora: String(item?.["Ancora"] ?? "").trim(),
      regiao,
      uf,
      cidade: String(item?.["Cidade"] ?? "").trim(),
      endereco: String(item?.["Endereço"] ?? "").trim(),
      cep: String(item?.["Código postal"] ?? "").trim(),
      latitude: coords.latitude,
      longitude: coords.longitude,
      foraDoBrasil: coords.foraDoBrasil,
      extras: {
        estrutura: String(item?.["Tipo de estructura vertical"] ?? "").trim(),
        altura: String(
          item?.["Altura total"] ?? item?.["Altura de la estructura"] ?? ""
        ).trim(),
        bairro: String(item?.["Bairro"] ?? "").trim(),
        regiao,
        collo: String(item?.["Collo"] ?? "").trim(),
        chaves: String(item?.["Localização das Chaves"] ?? "").trim(),
      },
    };
  });
}

function normalizeSba(rawList) {
  return rawList.map((item, idx) => {
    const siteId = String(item?.["Site ID"] ?? "").trim();
    const coords = parseSiteCoords(item?.["Latitude"], item?.["Longitude"]);

    return {
      id: `sba:${idx}`,
      fonte: "sba",
      fonteLabel: SGR_SITE_FONTES.sba.label,
      codigo: siteId || `SBA-${idx + 1}`,
      nome: siteId || `Site SBA #${idx + 1}`,
      armario: "",
      msan: "",
      tipo: String(item?.["Tipo"] ?? "").trim(),
      status: "",
      detentora: "SBA Towers",
      ancora: "",
      regiao: "",
      uf: resolveUf(String(item?.["UF"] ?? "")),
      cidade: String(item?.["Cidade"] ?? "").trim(),
      endereco: String(item?.["Endereço"] ?? "").trim(),
      cep: "",
      latitude: coords.latitude,
      longitude: coords.longitude,
      foraDoBrasil: coords.foraDoBrasil,
      extras: null,
    };
  });
}

const getCache = () => {
  if (!globalThis.__aesirSgrSitesCache) {
    globalThis.__aesirSgrSitesCache = new Map();
  }
  return globalThis.__aesirSgrSitesCache;
};

export function loadSgrSiteSource(fonteId) {
  const cfg = SGR_SITE_FONTES[fonteId];
  if (!cfg) return null;

  const cache = getCache();
  if (cache.has(fonteId)) {
    return cache.get(fonteId);
  }

  const filePath = path.join(
    process.cwd(),
    "src",
    "lib",
    "data",
    "sites",
    cfg.file
  );
  const rawContent = fs.readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(rawContent);
  const rawList = Array.isArray(parsed) ? parsed : [];

  let allItems = [];
  if (fonteId === "isystems") allItems = normalizeISystems(rawList);
  else if (fonteId === "ihs") allItems = normalizeIhs(rawList);
  else if (fonteId === "sba") allItems = normalizeSba(rawList);

  const validItems = allItems.filter(
    (item) => item.latitude !== null && item.longitude !== null
  );

  const ufsSet = new Set();
  const tiposSet = new Set();
  const detentorasSet = new Set();
  const ancorasSet = new Set();
  const statusesSet = new Set();
  const regioesSet = new Set();

  for (const it of validItems) {
    if (it.uf) ufsSet.add(it.uf);
    if (it.tipo) tiposSet.add(it.tipo);
    if (it.detentora) detentorasSet.add(it.detentora);
    if (it.ancora) ancorasSet.add(it.ancora);
    if (it.status) statusesSet.add(it.status);
    if (it.regiao) regioesSet.add(it.regiao);
  }

  const sortAlpha = (set) =>
    Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const entry = {
    fonte: fonteId,
    fonteLabel: cfg.label,
    totalBase: allItems.length,
    totalComCoordenadas: validItems.length,
    totalSemCoordenadas: allItems.length - validItems.length,
    items: validItems,
    filtrosDisponiveis: {
      ufs: sortAlpha(ufsSet),
      tipos: sortAlpha(tiposSet),
      detentoras: sortAlpha(detentorasSet),
      ancoras: sortAlpha(ancorasSet),
      statuses: sortAlpha(statusesSet),
      regioes: sortAlpha(regioesSet),
    },
  };

  cache.set(fonteId, entry);
  return entry;
}
