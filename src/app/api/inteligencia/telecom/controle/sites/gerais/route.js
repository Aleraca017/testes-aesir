import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { authorize } from "@/lib/authorize";
import { BRASIL_UFS } from "@/constants/brasil-ufs";

const PAGE_SIZE_DEFAULT = 20;
const PAGE_SIZE_MAX = 50;

const FONTES_CONFIG = {
  isystems: {
    id: "isystems",
    label: "Sites I-Systems (TIM)",
    file: "sites-i-systems.json",
  },
  ihs: {
    id: "ihs",
    label: "Sites IHS Towers (Vertis)",
    file: "sites-ihs-towers.json",
  },
  sba: {
    id: "sba",
    label: "Sites SBA Towers",
    file: "sites-sba.json",
  },
};

// Mapa nome do estado -> sigla UF (para IHS que traz "Estado2": "São Paulo")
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
  const match = endereco.match(/\s-\s([^-\n]+?)\s-\s([A-Za-z]{2})\s*$/);
  if (match) {
    const uf = resolveUf(match[2]);
    if (uf) {
      return { cidade: match[1].trim(), uf };
    }
  }
  return { uf: "", cidade: "" };
}

function parseCoord(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeISystems(rawList) {
  return rawList.map((item, idx) => {
    const armario = String(item?.["ARMÁRIO"] ?? "").trim();
    const msan = String(item?.["DSLAN 1"] ?? "").trim();
    const endereco = String(item?.["Endereço"] ?? "").trim();
    const { uf, cidade } = extractUfCidadeFromEndereco(endereco);

    return {
      id: `isystems:${idx}`,
      fonte: "isystems",
      fonteLabel: FONTES_CONFIG.isystems.label,
      codigo: armario || msan || `ISYS-${idx + 1}`,
      nome: armario || msan || `Site I-Systems #${idx + 1}`,
      armario,
      msan,
      tipo: String(item?.["Rede"] ?? "").trim(),
      status: "",
      detentora: String(item?.["Detentora"] ?? "").trim(),
      ancora: "TIM",
      uf,
      cidade,
      endereco,
      cep: "",
      latitude: parseCoord(item?.["Lat"]),
      longitude: parseCoord(item?.["Long"]),
      extras: null,
    };
  });
}

function normalizeIhs(rawList) {
  return rawList.map((item, idx) => {
    const codigo = String(item?.["Código"] ?? "").trim();
    const nome = String(item?.["Nome"] ?? "").trim();
    const uf = resolveUf(String(item?.["Estado2"] ?? ""));

    return {
      id: `ihs:${idx}`,
      fonte: "ihs",
      fonteLabel: FONTES_CONFIG.ihs.label,
      codigo: codigo || nome || `IHS-${idx + 1}`,
      nome: nome || codigo || `Site IHS #${idx + 1}`,
      armario: "",
      msan: "",
      tipo: String(item?.["Tipo de Site"] ?? "").trim(),
      status: String(item?.["Estado"] ?? "").trim(),
      detentora: String(item?.["Propietario"] ?? "").trim(),
      ancora: String(item?.["Ancora"] ?? "").trim(),
      uf,
      cidade: String(item?.["Cidade"] ?? "").trim(),
      endereco: String(item?.["Endereço"] ?? "").trim(),
      cep: String(item?.["Código postal"] ?? "").trim(),
      latitude: parseCoord(item?.["Latitude"]),
      longitude: parseCoord(item?.["Longitude"]),
      extras: {
        estrutura: String(item?.["Tipo de estructura vertical"] ?? "").trim(),
        altura: String(item?.["Altura total"] ?? item?.["Altura de la estructura"] ?? "").trim(),
        bairro: String(item?.["Bairro"] ?? "").trim(),
        regiao: String(item?.["Região"] ?? "").trim(),
        collo: String(item?.["Collo"] ?? "").trim(),
        chaves: String(item?.["Localização das Chaves"] ?? "").trim(),
      },
    };
  });
}

function normalizeSba(rawList) {
  return rawList.map((item, idx) => {
    const siteId = String(item?.["Site ID"] ?? "").trim();
    return {
      id: `sba:${idx}`,
      fonte: "sba",
      fonteLabel: FONTES_CONFIG.sba.label,
      codigo: siteId || `SBA-${idx + 1}`,
      nome: siteId || `Site SBA #${idx + 1}`,
      armario: "",
      msan: "",
      tipo: String(item?.["Tipo"] ?? "").trim(),
      status: "",
      detentora: "SBA Towers",
      ancora: "",
      uf: resolveUf(String(item?.["UF"] ?? "")),
      cidade: String(item?.["Cidade"] ?? "").trim(),
      endereco: String(item?.["Endereço"] ?? "").trim(),
      cep: "",
      latitude: parseCoord(item?.["Latitude"]),
      longitude: parseCoord(item?.["Longitude"]),
      extras: null,
    };
  });
}

// Cache em memória por fonte para evitar reler arquivos grandes a cada requisição
const sourceCache = new Map();

function loadFonteData(fonteId) {
  const cfg = FONTES_CONFIG[fonteId];
  if (!cfg) return null;

  if (sourceCache.has(fonteId)) {
    return sourceCache.get(fonteId);
  }

  const filePath = path.join(process.cwd(), "src", "lib", "data", "sites", cfg.file);
  const rawContent = fs.readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(rawContent);
  const rawList = Array.isArray(parsed) ? parsed : [];

  let items = [];
  if (fonteId === "isystems") items = normalizeISystems(rawList);
  else if (fonteId === "ihs") items = normalizeIhs(rawList);
  else if (fonteId === "sba") items = normalizeSba(rawList);

  const ufsSet = new Set();
  const tiposSet = new Set();
  const detentorasSet = new Set();
  const statusSet = new Set();

  for (const it of items) {
    if (it.uf) ufsSet.add(it.uf);
    if (it.tipo) tiposSet.add(it.tipo);
    if (it.detentora) detentorasSet.add(it.detentora);
    if (it.status) statusSet.add(it.status);
  }

  const sortAlpha = (set) =>
    Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const entry = {
    items,
    filtrosDisponiveis: {
      ufs: sortAlpha(ufsSet),
      tipos: sortAlpha(tiposSet),
      detentoras: sortAlpha(detentorasSet),
      statuses: sortAlpha(statusSet),
    },
  };

  sourceCache.set(fonteId, entry);
  return entry;
}

// GET /api/inteligencia/telecom/controle/sites/gerais
// Apenas verificação (sem controle de permissões específicas), exige apenas sessão autenticada.
export async function GET(request) {
  try {
    const auth = await authorize({ request });
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const fonteParam = (searchParams.get("fonte") || "isystems").toLowerCase();
    const fonte = FONTES_CONFIG[fonteParam] ? fonteParam : "isystems";

    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const uf = (searchParams.get("uf") || "").trim().toUpperCase();
    const tipo = (searchParams.get("tipo") || "").trim();
    const detentora = (searchParams.get("detentora") || "").trim();
    const status = (searchParams.get("status") || "").trim();

    const pageRaw = Number.parseInt(searchParams.get("page") || "1", 10);
    const pageSizeRaw = Number.parseInt(
      searchParams.get("pageSize") || String(PAGE_SIZE_DEFAULT),
      10
    );
    const pageSize = Math.max(
      1,
      Math.min(PAGE_SIZE_MAX, Number.isFinite(pageSizeRaw) ? pageSizeRaw : PAGE_SIZE_DEFAULT)
    );

    const data = loadFonteData(fonte);
    if (!data) {
      return NextResponse.json(
        { code: "NOT_FOUND", error: "Fonte de dados não encontrada." },
        { status: 404 }
      );
    }

    const filtrados = data.items.filter((item) => {
      if (uf && item.uf !== uf) return false;
      if (tipo && item.tipo !== tipo) return false;
      if (detentora && item.detentora !== detentora) return false;
      if (status && item.status !== status) return false;

      if (!q) return true;
      return (
        item.codigo.toLowerCase().includes(q) ||
        item.nome.toLowerCase().includes(q) ||
        item.armario.toLowerCase().includes(q) ||
        item.msan.toLowerCase().includes(q) ||
        item.endereco.toLowerCase().includes(q) ||
        item.cidade.toLowerCase().includes(q) ||
        item.uf.toLowerCase().includes(q) ||
        item.detentora.toLowerCase().includes(q) ||
        item.ancora.toLowerCase().includes(q)
      );
    });

    const total = filtrados.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(
      1,
      Math.min(totalPages, Number.isFinite(pageRaw) ? pageRaw : 1)
    );
    const start = (page - 1) * pageSize;
    const sites = filtrados.slice(start, start + pageSize);

    return NextResponse.json({
      fonte,
      fonteLabel: FONTES_CONFIG[fonte].label,
      totalFonte: data.items.length,
      total,
      page,
      pageSize,
      totalPages,
      sites,
      filtrosDisponiveis: data.filtrosDisponiveis,
    });
  } catch (error) {
    console.error("[TELECOM_SITES_GERAIS_GET]", error?.message || error);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar a base de sites gerais.",
      },
      { status: 500 }
    );
  }
}
