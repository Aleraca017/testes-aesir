// Utilitário puro (client-side, zero dependências externas) para ler planilhas de rastreadores
// (.xlsx, .csv, .tsv, .txt, .xls HTML/XML, .json/.geojson) e reconhecer colunas geográficas.

function normalizeHeaderText(val) {
  return String(val ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function decodeTextBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  // Remove UTF-8 BOM se presente
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    start = 3;
  }
  const view = start > 0 ? bytes.subarray(start) : bytes;

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(view);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(view);
    } catch {
      return new TextDecoder("latin1").decode(view);
    }
  }
}

// ---------- Parser de Coordenadas Flexível (Decimal, Vírgula, DMS, DDM, WKT, Par) ----------

export function parseSingleCoordinate(raw, axisHint = null) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;

  // Verifica padrão DMS: 23°33'01.8"S ou 23° 33' 01,8'' O
  const dmsMatch = text.match(
    /^\s*([NSWOE])?\s*([+-]?\d+(?:[.,]\d+)?)\s*[°º]\s*(\d+(?:[.,]\d+)?)\s*[′']\s*(?:(\d+(?:[.,]\d+)?)\s*(?:["″]|''|´´)?)?\s*([NSWOE])?\s*$/i
  );
  if (dmsMatch) {
    const dir = (dmsMatch[1] || dmsMatch[5] || "").toUpperCase();
    const deg = Number(dmsMatch[2].replace(",", "."));
    const min = Number(dmsMatch[3].replace(",", "."));
    const sec = dmsMatch[4] ? Number(dmsMatch[4].replace(",", ".")) : 0;
    if (
      Number.isFinite(deg) &&
      Number.isFinite(min) &&
      Number.isFinite(sec) &&
      min < 60 &&
      sec < 60
    ) {
      let val = Math.abs(deg) + min / 60 + sec / 3600;
      if (deg < 0 || dir === "S" || dir === "W" || dir === "O") {
        val = -val;
      }
      return val;
    }
  }

  // Verifica número decimal com sinal ou sufixo/prefixo N/S/W/O/E (ex.: "-23,55052", "23.5505 S", "46,6333° O")
  const dirMatch = text.match(
    /^\s*([NSWOE])?\s*([+-]?\d+(?:[.,]\d+)?)\s*[°º]?\s*([NSWOE])?\s*$/i
  );
  if (dirMatch) {
    const dir = (dirMatch[1] || dirMatch[3] || "").toUpperCase();
    const num = Number(dirMatch[2].replace(",", "."));
    if (!Number.isFinite(num)) return null;
    if (dir === "S" || dir === "W" || dir === "O") {
      return -Math.abs(num);
    }
    if (dir === "N" || dir === "E") {
      return Math.abs(num);
    }
    if (axisHint === "lat" && (num < -90 || num > 90)) return null;
    if (axisHint === "lng" && (num < -180 || num > 180)) return null;
    return num;
  }

  // Fallback para número simples com separador de milhar acidental? Não converte datas/horas em coords.
  return null;
}

export function isValidLatLng(lat, lng) {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseCombinedCoordinatePair(raw) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;

  // WKT POINT(lng lat)
  const wktMatch = text.match(
    /^POINT\s*\(\s*([+-]?\d+(?:[.,]\d+)?)\s+([+-]?\d+(?:[.,]\d+)?)\s*\)$/i
  );
  if (wktMatch) {
    const lng = Number(wktMatch[1].replace(",", "."));
    const lat = Number(wktMatch[2].replace(",", "."));
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Par separado por ";" ou "|" ou "/" ou espaço ou vírgula (quando usar ponto decimal)
  const dmsPairMatch = text.match(
    /^\s*(\d+(?:[.,]\d+)?\s*[°º]\s*\d+(?:[.,]\d+)?\s*[′']\s*(?:\d+(?:[.,]\d+)?\s*(?:["″]|'')?)?\s*[NS])\s*[,;/\s]+\s*(\d+(?:[.,]\d+)?\s*[°º]\s*\d+(?:[.,]\d+)?\s*[′']\s*(?:\d+(?:[.,]\d+)?\s*(?:["″]|'')?)?\s*[WOE])\s*$/i
  );
  if (dmsPairMatch) {
    const lat = parseSingleCoordinate(dmsPairMatch[1], "lat");
    const lng = parseSingleCoordinate(dmsPairMatch[2], "lng");
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Par separado explicitamente por ";" ou "|" ou "/"
  for (const sep of [";", "|", "/"]) {
    if (text.includes(sep)) {
      const parts = text.split(sep).map((p) => p.trim()).filter(Boolean);
      if (parts.length === 2) {
        const lat = parseSingleCoordinate(parts[0], "lat");
        const lng = parseSingleCoordinate(parts[1], "lng");
        if (isValidLatLng(lat, lng)) return { lat, lng };
      }
    }
  }

  // Par "-23.55052, -46.63331" ou "-23.55052 -46.63331"
  const decPairMatch = text.match(
    /^\s*([+-]?\d+(?:\.\d+)?)\s*[,\s]\s*([+-]?\d+(?:\.\d+)?)\s*$/
  );
  if (decPairMatch) {
    const lat = Number(decPairMatch[1]);
    const lng = Number(decPairMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Par com vírgula decimal separado por espaço: "-23,55052 -46,63331"
  const brSpacePairMatch = text.match(
    /^\s*([+-]?\d+,\d+)\s+([+-]?\d+,\d+)\s*$/
  );
  if (brSpacePairMatch) {
    const lat = Number(brSpacePairMatch[1].replace(",", "."));
    const lng = Number(brSpacePairMatch[2].replace(",", "."));
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

// ---------- Parser CSV / TSV / TXT ----------

function detectCsvDelimiter(text) {
  const sampleLines = text
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

  if (sampleLines.length === 0) return ",";

  const candidates = [";", ",", "\t", "|"];
  let bestDelim = ";";
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          count += 1;
        }
      }
      return count;
    });

    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;

    const avg = nonZero.reduce((a, b) => a + b, 0) / counts.length;
    const freqMap = new Map();
    for (const c of nonZero) {
      freqMap.set(c, (freqMap.get(c) || 0) + 1);
    }
    const maxMode = Math.max(...freqMap.values());
    const consistency = maxMode / sampleLines.length;
    const score = avg * (0.5 + consistency);

    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestScore > 0 ? bestDelim : ",";
}

export function parseDelimitedText(text) {
  const clean = String(text ?? "").replace(/^\uFEFF/, "");
  if (!clean.trim()) return [];

  const delim = detectCsvDelimiter(clean);
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((v) => String(v ?? "").trim() !== ""));
}

// ---------- Parser XLSX Puro (ZIP Central Directory + DecompressionStream) ----------

function readUint16LE(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32LE(bytes, offset) {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

async function decompressDeflateRaw(compressedBytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Seu navegador não suporta descompressão nativa de arquivos .xlsx. Exporte a planilha como .csv."
    );
  }
  const stream = new Blob([compressedBytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

async function unzipXlsxEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const decoder = new TextDecoder("utf-8");

  // Localiza End of Central Directory (PK\x05\x06) de trás para frente
  const minOffset = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error("Arquivo .xlsx inválido ou corrompido.");
  }

  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const centralDirOffset = readUint32LE(bytes, eocdOffset + 16);

  const entries = new Map();
  let pos = centralDirOffset;

  for (let i = 0; i < totalEntries && pos + 46 <= bytes.length; i += 1) {
    if (
      bytes[pos] !== 0x50 ||
      bytes[pos + 1] !== 0x4b ||
      bytes[pos + 2] !== 0x01 ||
      bytes[pos + 3] !== 0x02
    ) {
      break;
    }

    const method = readUint16LE(bytes, pos + 10);
    const compressedSize = readUint32LE(bytes, pos + 20);
    const nameLen = readUint16LE(bytes, pos + 28);
    const extraLen = readUint16LE(bytes, pos + 30);
    const commentLen = readUint16LE(bytes, pos + 32);
    const localHeaderOffset = readUint32LE(bytes, pos + 42);

    const fileName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (!fileName || fileName.endsWith("/")) continue;

    if (
      localHeaderOffset + 30 <= bytes.length &&
      bytes[localHeaderOffset] === 0x50 &&
      bytes[localHeaderOffset + 1] === 0x4b &&
      bytes[localHeaderOffset + 2] === 0x03 &&
      bytes[localHeaderOffset + 3] === 0x04
    ) {
      const localNameLen = readUint16LE(bytes, localHeaderOffset + 26);
      const localExtraLen = readUint16LE(bytes, localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compressedSize);

      entries.set(fileName, { method, slice });
    }
  }

  async function readEntryText(name) {
    const entry = entries.get(name);
    if (!entry) return null;
    let rawBytes;
    if (entry.method === 0) {
      rawBytes = entry.slice;
    } else if (entry.method === 8) {
      rawBytes = await decompressDeflateRaw(entry.slice);
    } else {
      throw new Error(`Método de compressão ZIP não suportado (${entry.method}).`);
    }
    return decoder.decode(rawBytes);
  }

  return { entries, readEntryText };
}

function excelColLettersToIndex(letters) {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function formatExcelSerialDate(serial, formatCode = "") {
  if (!Number.isFinite(serial) || serial < 0 || serial > 2958465) {
    return String(serial);
  }
  // Base Excel 1900 (com ajuste do bug do ano bissexto 1900)
  const utcMs = Math.round((serial - 25569) * 86400 * 1000);
  const dt = new Date(utcMs);
  if (Number.isNaN(dt.getTime())) return String(serial);

  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = dt.getUTCFullYear();
  const hh = String(dt.getUTCHours()).padStart(2, "0");
  const min = String(dt.getUTCMinutes()).padStart(2, "0");
  const ss = String(dt.getUTCSeconds()).padStart(2, "0");

  const hasTime =
    Math.abs(serial - Math.floor(serial)) > 0.00001 ||
    /[hs]/i.test(formatCode);

  if (serial < 1) {
    return `${hh}:${min}:${ss}`;
  }
  return hasTime ? `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}` : `${dd}/${mm}/${yyyy}`;
}

function isExcelDateFormatId(numFmtId, customFormatsMap) {
  if (
    (numFmtId >= 14 && numFmtId <= 22) ||
    (numFmtId >= 27 && numFmtId <= 36) ||
    (numFmtId >= 45 && numFmtId <= 47) ||
    (numFmtId >= 50 && numFmtId <= 58)
  ) {
    return true;
  }
  const code = customFormatsMap.get(numFmtId);
  if (!code) return false;
  const cleaned = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "");
  return /[ymdh]/i.test(cleaned);
}

function parseSharedStringsXml(xmlText) {
  if (!xmlText) return [];
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const siNodes = doc.getElementsByTagName("si");
  const list = [];
  for (let i = 0; i < siNodes.length; i += 1) {
    const tNodes = siNodes[i].getElementsByTagName("t");
    let full = "";
    for (let j = 0; j < tNodes.length; j += 1) {
      full += tNodes[j].textContent || "";
    }
    list.push(full);
  }
  return list;
}

function parseStylesDateMap(xmlText) {
  const dateStyleIndices = new Map();
  if (!xmlText) return dateStyleIndices;

  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const customFormats = new Map();
  const numFmts = doc.getElementsByTagName("numFmt");
  for (let i = 0; i < numFmts.length; i += 1) {
    const id = Number(numFmts[i].getAttribute("numFmtId"));
    const code = numFmts[i].getAttribute("formatCode") || "";
    if (Number.isFinite(id)) customFormats.set(id, code);
  }

  const cellXfsNode = doc.getElementsByTagName("cellXfs")[0];
  if (!cellXfsNode) return dateStyleIndices;

  const xfs = cellXfsNode.getElementsByTagName("xf");
  for (let i = 0; i < xfs.length; i += 1) {
    const numFmtId = Number(xfs[i].getAttribute("numFmtId"));
    if (Number.isFinite(numFmtId) && isExcelDateFormatId(numFmtId, customFormats)) {
      dateStyleIndices.set(i, customFormats.get(numFmtId) || "");
    }
  }
  return dateStyleIndices;
}

function parseWorksheetXml(xmlText, sharedStrings, dateStyles) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const rowNodes = doc.getElementsByTagName("row");
  const matrix = [];

  for (let r = 0; r < rowNodes.length; r += 1) {
    const rowEl = rowNodes[r];
    const cellNodes = rowEl.getElementsByTagName("c");
    const rowValues = [];
    let fallbackCol = 0;

    for (let c = 0; c < cellNodes.length; c += 1) {
      const cellEl = cellNodes[c];
      const ref = cellEl.getAttribute("r") || "";
      const colMatch = ref.match(/^([A-Z]+)\d+$/i);
      const colIdx = colMatch
        ? excelColLettersToIndex(colMatch[1].toUpperCase())
        : fallbackCol;
      fallbackCol = colIdx + 1;

      const type = cellEl.getAttribute("t") || "";
      const styleAttr = cellEl.getAttribute("s");
      const styleIdx = styleAttr !== null ? Number(styleAttr) : -1;

      let value = "";
      if (type === "inlineStr") {
        const tNodes = cellEl.getElementsByTagName("t");
        for (let k = 0; k < tNodes.length; k += 1) {
          value += tNodes[k].textContent || "";
        }
      } else {
        const vNode = cellEl.getElementsByTagName("v")[0];
        const rawV = vNode ? vNode.textContent || "" : "";

        if (type === "s") {
          const sIdx = Number(rawV);
          value =
            Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined
              ? sharedStrings[sIdx]
              : "";
        } else if (type === "b") {
          value = rawV === "1" ? "Sim" : "Não";
        } else if (type === "str" || type === "e") {
          value = rawV;
        } else if (rawV !== "" && dateStyles.has(styleIdx)) {
          const num = Number(rawV);
          value = Number.isFinite(num)
            ? formatExcelSerialDate(num, dateStyles.get(styleIdx))
            : rawV;
        } else {
          value = rawV;
        }
      }

      while (rowValues.length <= colIdx) rowValues.push("");
      rowValues[colIdx] = String(value ?? "").trim();
    }

    if (rowValues.some((v) => v !== "")) {
      matrix.push(rowValues);
    }
  }

  return matrix;
}

async function parseXlsxBuffer(arrayBuffer) {
  const { entries, readEntryText } = await unzipXlsxEntries(arrayBuffer);

  const workbookXml = await readEntryText("xl/workbook.xml");
  if (!workbookXml) {
    throw new Error("Estrutura de planilha .xlsx inválida (workbook.xml ausente).");
  }

  const relsXml = await readEntryText("xl/_rels/workbook.xml.rels");
  const relMap = new Map();
  if (relsXml) {
    const relDoc = new DOMParser().parseFromString(relsXml, "application/xml");
    const rels = relDoc.getElementsByTagName("Relationship");
    for (let i = 0; i < rels.length; i += 1) {
      const id = rels[i].getAttribute("Id");
      let target = rels[i].getAttribute("Target") || "";
      target = target.replace(/^\/+/, "");
      if (!target.startsWith("xl/")) {
        target = `xl/${target}`;
      }
      if (id) relMap.set(id, target);
    }
  }

  const [sharedXml, stylesXml] = await Promise.all([
    readEntryText("xl/sharedStrings.xml"),
    readEntryText("xl/styles.xml"),
  ]);
  const sharedStrings = parseSharedStringsXml(sharedXml);
  const dateStyles = parseStylesDateMap(stylesXml);

  const wbDoc = new DOMParser().parseFromString(workbookXml, "application/xml");
  const sheetNodes = wbDoc.getElementsByTagName("sheet");

  const sheets = [];
  for (let i = 0; i < sheetNodes.length; i += 1) {
    const name = sheetNodes[i].getAttribute("name") || `Planilha ${i + 1}`;
    const rId =
      sheetNodes[i].getAttribute("r:id") ||
      sheetNodes[i].getAttributeNS(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        "id"
      );
    let path = rId ? relMap.get(rId) : null;
    if (!path) {
      path = `xl/worksheets/sheet${i + 1}.xml`;
    }
    if (!entries.has(path)) continue;

    const sheetXml = await readEntryText(path);
    if (!sheetXml) continue;

    const rows = parseWorksheetXml(sheetXml, sharedStrings, dateStyles);
    if (rows.length > 0) {
      sheets.push({ name, rows });
    }
  }

  if (sheets.length === 0) {
    throw new Error("Nenhuma aba com dados foi encontrada no arquivo .xlsx.");
  }

  return sheets;
}

// ---------- Parser HTML Table / SpreadsheetML (.xls legado de portais web) ----------

function parseHtmlOrXmlSpreadsheet(text) {
  const doc = new DOMParser().parseFromString(text, "text/html");
  const tables = doc.querySelectorAll("table");
  if (tables.length > 0) {
    const sheets = [];
    tables.forEach((tbl, idx) => {
      const rows = [];
      tbl.querySelectorAll("tr").forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll("th, td")).map((td) =>
          (td.textContent || "").replace(/\s+/g, " ").trim()
        );
        if (cells.some(Boolean)) rows.push(cells);
      });
      if (rows.length > 0) {
        sheets.push({ name: `Tabela ${idx + 1}`, rows });
      }
    });
    if (sheets.length > 0) return sheets;
  }

  // Tenta XML SpreadsheetML 2003 (<Worksheet><Table><Row><Cell><Data>)
  const xmlDoc = new DOMParser().parseFromString(text, "application/xml");
  const worksheets = xmlDoc.getElementsByTagName("Worksheet");
  if (worksheets.length > 0) {
    const sheets = [];
    for (let i = 0; i < worksheets.length; i += 1) {
      const name = worksheets[i].getAttribute("ss:Name") || `Planilha ${i + 1}`;
      const rows = [];
      const rowEls = worksheets[i].getElementsByTagName("Row");
      for (let r = 0; r < rowEls.length; r += 1) {
        const cells = [];
        const cellEls = rowEls[r].getElementsByTagName("Cell");
        for (let c = 0; c < cellEls.length; c += 1) {
          const dataEl = cellEls[c].getElementsByTagName("Data")[0];
          cells.push((dataEl?.textContent || "").trim());
        }
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length > 0) sheets.push({ name, rows });
    }
    if (sheets.length > 0) return sheets;
  }

  return null;
}

// ---------- Parser JSON / GeoJSON ----------

function parseJsonOrGeoJson(text) {
  const parsed = JSON.parse(text);

  if (parsed?.type === "FeatureCollection" && Array.isArray(parsed.features)) {
    const headersSet = new Set(["latitude", "longitude"]);
    for (const f of parsed.features.slice(0, 50)) {
      if (f?.properties && typeof f.properties === "object") {
        Object.keys(f.properties).forEach((k) => headersSet.add(k));
      }
    }
    const headers = Array.from(headersSet);
    const rows = [headers];
    for (const f of parsed.features) {
      const coords = f?.geometry?.type === "Point" ? f.geometry.coordinates : null;
      const lng = Array.isArray(coords) ? coords[0] : "";
      const lat = Array.isArray(coords) ? coords[1] : "";
      const props = f?.properties || {};
      rows.push(
        headers.map((h) => {
          if (h === "latitude") return lat ?? "";
          if (h === "longitude") return lng ?? "";
          return props[h] !== undefined && props[h] !== null ? String(props[h]) : "";
        })
      );
    }
    return [{ name: "GeoJSON", rows }];
  }

  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.data)
    ? parsed.data
    : Array.isArray(parsed?.rows)
    ? parsed.rows
    : null;

  if (!list || list.length === 0) {
    throw new Error("JSON inválido: informe uma lista de objetos ou GeoJSON.");
  }

  if (Array.isArray(list[0])) {
    return [
      {
        name: "JSON",
        rows: list.map((r) => r.map((v) => String(v ?? "").trim())),
      },
    ];
  }

  const headersSet = new Set();
  for (const obj of list.slice(0, 100)) {
    if (obj && typeof obj === "object") {
      Object.keys(obj).forEach((k) => headersSet.add(k));
    }
  }
  const headers = Array.from(headersSet);
  const rows = [
    headers,
    ...list.map((obj) =>
      headers.map((h) =>
        obj?.[h] !== undefined && obj?.[h] !== null ? String(obj[h]) : ""
      )
    ),
  ];

  return [{ name: "JSON", rows }];
}

// ---------- Entrada Principal de Leitura ----------

export async function parseSpreadsheetFile(file) {
  if (!file) throw new Error("Nenhum arquivo selecionado.");
  const fileName = file.name || "planilha";
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Detecta assinatura ZIP (PK\x03\x04) mesmo se extensão diferir
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (ext === "xlsx" || (isZip && ext !== "json")) {
    const sheets = await parseXlsxBuffer(buffer);
    return { fileName, sheets };
  }

  // Detecta OLE2 binário legado (.xls clássico BIFF8)
  const isLegacyOle =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;
  if (isLegacyOle) {
    throw new Error(
      "Formato .xls binário legado não é suportado diretamente. Abra no Excel e salve como .xlsx ou .csv."
    );
  }

  const text = decodeTextBuffer(bytes);

  if (ext === "json" || ext === "geojson") {
    return { fileName, sheets: parseJsonOrGeoJson(text) };
  }

  // Muitos sistemas de rastreador exportam .xls como HTML table ou XML
  if (
    ext === "xls" ||
    /^\s*<(?:!doctype|html|table|\?xml|workbook)/i.test(text)
  ) {
    const htmlSheets = parseHtmlOrXmlSpreadsheet(text);
    if (htmlSheets) return { fileName, sheets: htmlSheets };
  }

  const rows = parseDelimitedText(text);
  if (rows.length === 0) {
    throw new Error("A planilha está vazia ou não foi possível extrair linhas.");
  }

  return {
    fileName,
    sheets: [{ name: "Dados", rows }],
  };
}

export function parsePastedSpreadsheetText(text, label = "Dados colados") {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) {
    throw new Error("Cole os dados da planilha antes de continuar.");
  }
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return { fileName: label, sheets: parseJsonOrGeoJson(trimmed) };
    } catch {
      // cai para delimitado
    }
  }
  const rows = parseDelimitedText(trimmed);
  if (rows.length < 2) {
    throw new Error(
      "Informe pelo menos o cabeçalho e 1 linha de dados com coordenadas."
    );
  }
  return {
    fileName: label,
    sheets: [{ name: "Dados", rows }],
  };
}

// ---------- Detecção de Cabeçalho e Colunas de Rastreador ----------

export function detectBestHeaderRowIndex(rows = []) {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const scanLimit = Math.min(10, rows.length - 1);
  let bestIdx = 0;
  let bestScore = -Infinity;

  for (let i = 0; i <= scanLimit; i += 1) {
    const row = rows[i] || [];
    const nonEmpty = row.filter((c) => String(c ?? "").trim() !== "");
    if (nonEmpty.length < 2) continue;

    // Penaliza linhas onde quase todas as células já parecem coordenadas numéricas puras
    const numericCount = nonEmpty.filter((c) =>
      /^[+-]?\d+(?:[.,]\d+)?$/.test(String(c).trim())
    ).length;
    const textCount = nonEmpty.length - numericCount;

    const nextRow = rows[i + 1] || [];
    const nextFilled = nextRow.filter((c) => String(c ?? "").trim() !== "").length;
    const score =
      nonEmpty.length * 2 +
      textCount * 2 -
      numericCount * 1.5 +
      (nextFilled >= nonEmpty.length - 1 ? 3 : 0);

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

export function extractSheetTable(rawRows = [], headerRowIndex = 0) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return { headers: [], dataRows: [] };
  }
  const safeHeaderIdx = Math.max(
    0,
    Math.min(headerRowIndex, rawRows.length - 1)
  );
  const rawHeader = rawRows[safeHeaderIdx] || [];
  const dataRows = rawRows.slice(safeHeaderIdx + 1);

  const maxCols = Math.max(
    rawHeader.length,
    ...dataRows.slice(0, 100).map((r) => r.length)
  );

  const seen = new Map();
  const headers = [];
  for (let c = 0; c < maxCols; c += 1) {
    let base = String(rawHeader[c] ?? "").trim();
    if (!base) base = `Coluna ${c + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    const label = count > 0 ? `${base} (${count + 1})` : base;
    headers.push({ index: c, label, normalized: normalizeHeaderText(label) });
  }

  return { headers, dataRows };
}

function scoreHeaderMatch(normHeader, exactList, partialList) {
  for (let i = 0; i < exactList.length; i += 1) {
    if (normHeader === exactList[i]) return 100 - i * 4;
  }
  for (let i = 0; i < partialList.length; i += 1) {
    if (normHeader.includes(partialList[i])) return 65 - i * 4;
  }
  return 0;
}

export function detectTrackerColumnSuggestions(headers = [], dataRows = []) {
  const sample = dataRows.slice(0, 40);

  let bestLat = { idx: "", score: 0 };
  let bestLng = { idx: "", score: 0 };
  let bestCombined = { idx: "", score: 0 };
  let bestTitle = { idx: "", score: 0 };
  let bestDesc = { idx: "", score: 0 };
  let bestWeight = { idx: "", score: 0 };
  let bestOrder = { idx: "", score: 0 };

  for (const h of headers) {
    const norm = h.normalized;
    const values = sample
      .map((r) => String(r[h.index] ?? "").trim())
      .filter(Boolean);

    // Avalia coluna combinada (Lat, Long juntos)
    let combinedHits = 0;
    let latHits = 0;
    let lngHits = 0;
    let numericHits = 0;

    for (const v of values) {
      if (parseCombinedCoordinatePair(v)) combinedHits += 1;
      const num = parseSingleCoordinate(v);
      if (num !== null) {
        numericHits += 1;
        if (num >= -90 && num <= 90) latHits += 1;
        if (num >= -180 && num <= 180) lngHits += 1;
      }
    }

    const sampleDenom = Math.max(1, values.length);
    const combinedRatio = combinedHits / sampleDenom;
    const latRatio = latHits / sampleDenom;
    const lngRatio = lngHits / sampleDenom;

    // Pontuação Latitude
    let latScore = scoreHeaderMatch(
      norm,
      ["latitude", "lat", "latitud", "coord_y", "lat_dec", "y"],
      ["lat", "latitude"]
    );
    if (norm.includes("long") || norm.includes("lng") || norm.includes("lon")) {
      latScore = 0;
    }
    if (latScore > 0 && latRatio >= 0.4) latScore += 30;
    else if (latScore === 0 && latRatio >= 0.8 && values.some((v) => /[.,]/.test(v))) {
      // Se valores parecem coordenadas brasileiras (-35..6)
      const brLatHits = values.filter((v) => {
        const n = parseSingleCoordinate(v);
        return n !== null && n >= -35 && n <= 6 && n !== 0;
      }).length;
      if (brLatHits / sampleDenom >= 0.7) latScore = 25;
    }
    if (latScore > bestLat.score) {
      bestLat = { idx: String(h.index), score: latScore };
    }

    // Pontuação Longitude
    let lngScore = scoreHeaderMatch(
      norm,
      ["longitude", "long", "lng", "lon", "longitud", "coord_x", "lon_dec", "x"],
      ["long", "lng", "lon", "longitude"]
    );
    if (norm === "latitude" || norm.startsWith("lat_")) lngScore = 0;
    if (lngScore > 0 && lngRatio >= 0.4) lngScore += 30;
    else if (lngScore === 0 && lngRatio >= 0.8 && values.some((v) => /[.,]/.test(v))) {
      const brLngHits = values.filter((v) => {
        const n = parseSingleCoordinate(v);
        return n !== null && n >= -75 && n <= -30;
      }).length;
      if (brLngHits / sampleDenom >= 0.7) lngScore = 25;
    }
    if (lngScore > bestLng.score) {
      bestLng = { idx: String(h.index), score: lngScore };
    }

    // Pontuação Coluna Combinada
    let combScore = scoreHeaderMatch(
      norm,
      ["coordenadas", "coords", "lat_long", "lat_lng", "latlong", "latlng"],
      ["coordenada", "lat_long", "lat_lng", "coord"]
    );
    if (combinedRatio >= 0.5) combScore += 55;
    if (combScore > bestCombined.score && combinedRatio >= 0.3) {
      bestCombined = { idx: String(h.index), score: combScore };
    }

    // Pontuação Título
    const titleScore = scoreHeaderMatch(
      norm,
      [
        "titulo",
        "title",
        "nome",
        "name",
        "label",
        "rotulo",
        "placa",
        "veiculo",
        "ponto",
        "local",
        "codigo",
        "identificacao",
        "rastreador",
        "evento",
        "cliente",
        "id",
      ],
      [
        "titulo",
        "title",
        "placa",
        "veiculo",
        "nome",
        "ponto",
        "rastreador",
        "equipamento",
        "cliente",
        "codigo",
        "identif",
      ]
    );
    if (titleScore > bestTitle.score) {
      bestTitle = { idx: String(h.index), score: titleScore };
    }

    // Pontuação Descrição (opcional)
    const descScore = scoreHeaderMatch(
      norm,
      [
        "descricao",
        "description",
        "desc",
        "observacao",
        "observacoes",
        "obs",
        "endereco",
        "logradouro",
        "evento",
        "referencia",
        "status",
        "detalhes",
        "mensagem",
        "comentario",
        "comentarios",
        "resumo",
        "info",
      ],
      [
        "descri",
        "observ",
        "enderec",
        "referen",
        "detalh",
        "event",
        "motivo",
        "coment",
        "historic",
      ]
    );
    if (descScore > bestDesc.score) {
      bestDesc = { idx: String(h.index), score: descScore };
    }

    // Pontuação Peso (Mapa de Calor)
    let weightScore = scoreHeaderMatch(
      norm,
      [
        "peso",
        "intensidade",
        "velocidade",
        "vel",
        "ocorrencias",
        "quantidade",
        "qtd",
        "tempo_parado",
        "duracao",
        "valor",
      ],
      ["peso", "intens", "veloc", "ocorrenc", "qtd", "durac"]
    );
    if (weightScore > 0 && numericHits / sampleDenom >= 0.4) weightScore += 20;
    if (weightScore > bestWeight.score && numericHits > 0) {
      bestWeight = { idx: String(h.index), score: weightScore };
    }

    // Pontuação Ordem / Data-Hora
    const orderScore = scoreHeaderMatch(
      norm,
      [
        "data_hora",
        "datahora",
        "timestamp",
        "dh_gps",
        "dt_gps",
        "data_gps",
        "data",
        "hora",
        "sequencia",
        "seq",
        "ordem",
      ],
      ["data_hora", "datahora", "timestamp", "dh_", "dt_", "data", "seq"]
    );
    if (orderScore > bestOrder.score) {
      bestOrder = { idx: String(h.index), score: orderScore };
    }
  }

  // Evita sugerir a mesma coluna para Lat e Lng
  if (bestLat.idx && bestLat.idx === bestLng.idx) {
    if (bestLat.score >= bestLng.score) bestLng = { idx: "", score: 0 };
    else bestLat = { idx: "", score: 0 };
  }

  // Decide modo padrão
  const useCombined =
    bestCombined.score >= 55 && (!bestLat.idx || !bestLng.idx);

  // Evita que descrição sugerida seja idêntica ao título
  if (bestDesc.idx && bestDesc.idx === bestTitle.idx) {
    bestDesc = { idx: "", score: 0 };
  }

  return {
    coordMode: useCombined ? "combined" : "separate",
    latCol: bestLat.idx,
    lngCol: bestLng.idx,
    combinedCol: bestCombined.idx,
    titleCol: bestTitle.idx,
    descCol: bestDesc.idx,
    weightCol: bestWeight.idx,
    orderCol: bestOrder.idx,
    confidence: {
      lat: bestLat.score >= 60 ? "high" : bestLat.idx ? "medium" : "none",
      lng: bestLng.score >= 60 ? "high" : bestLng.idx ? "medium" : "none",
      combined: bestCombined.score >= 60 ? "high" : bestCombined.idx ? "medium" : "none",
      title: bestTitle.score >= 60 ? "high" : bestTitle.idx ? "medium" : "none",
      desc: bestDesc.score >= 60 ? "high" : bestDesc.idx ? "medium" : "none",
    },
  };
}

export function buildPointsFromMappedSheet({
  headers = [],
  dataRows = [],
  mapping,
  ignoreZeroCoords = true,
  layerId = "layer",
}) {
  const {
    coordMode = "separate",
    latCol = "",
    lngCol = "",
    combinedCol = "",
    titleCol = "",
    descCol = "",
    weightCol = "",
    orderCol = "",
    extraCols = [],
  } = mapping || {};

  const latIdx = latCol !== "" ? Number(latCol) : -1;
  const lngIdx = lngCol !== "" ? Number(lngCol) : -1;
  const combIdx = combinedCol !== "" ? Number(combinedCol) : -1;
  const titleIdx = titleCol !== "" ? Number(titleCol) : -1;
  const descIdx = descCol !== "" ? Number(descCol) : -1;
  const weightIdx = weightCol !== "" ? Number(weightCol) : -1;
  const orderIdx = orderCol !== "" ? Number(orderCol) : -1;

  const extraDescriptors = extraCols
    .map((idxStr) => headers.find((h) => String(h.index) === String(idxStr)))
    .filter(Boolean);

  const points = [];
  let ignoredZero = 0;
  let invalidCount = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    if (!row || row.every((c) => String(c ?? "").trim() === "")) continue;

    let lat = null;
    let lng = null;

    if (coordMode === "combined") {
      if (combIdx >= 0) {
        const pair = parseCombinedCoordinatePair(row[combIdx]);
        if (pair) {
          lat = pair.lat;
          lng = pair.lng;
        }
      }
    } else if (latIdx >= 0 && lngIdx >= 0) {
      lat = parseSingleCoordinate(row[latIdx], "lat");
      lng = parseSingleCoordinate(row[lngIdx], "lng");
    }

    if (!isValidLatLng(lat, lng)) {
      invalidCount += 1;
      continue;
    }

    if (ignoreZeroCoords && lat === 0 && lng === 0) {
      ignoredZero += 1;
      continue;
    }

    const rawTitle = titleIdx >= 0 ? String(row[titleIdx] ?? "").trim() : "";
    const title = rawTitle || `Ponto #${points.length + 1}`;
    const description =
      descIdx >= 0 ? String(row[descIdx] ?? "").trim() : "";

    let weight = 1;
    if (weightIdx >= 0) {
      const parsedW = Number(String(row[weightIdx] ?? "").replace(",", "."));
      if (Number.isFinite(parsedW) && parsedW > 0) {
        weight = parsedW;
      }
    }

    const orderValue = orderIdx >= 0 ? String(row[orderIdx] ?? "").trim() : "";

    const extras = {};
    for (const h of extraDescriptors) {
      const val = String(row[h.index] ?? "").trim();
      if (val) extras[h.label] = val;
    }

    points.push({
      id: `${layerId}-pt-${i + 1}`,
      rowNumber: i + 1,
      title,
      description,
      latitude: lat,
      longitude: lng,
      weight,
      orderValue,
      extras,
    });
  }

  return {
    points,
    stats: {
      totalRows: dataRows.length,
      validCount: points.length,
      ignoredZero,
      invalidCount,
    },
  };
}
