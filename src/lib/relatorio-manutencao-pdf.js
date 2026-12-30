import PDFDocument from "pdfkit";
import path from "node:path";
import { readFile } from "node:fs/promises";

const PAGE_WIDTH = 595.28; // A4 width (pt)
const PAGE_HEIGHT = 841.89; // A4 height (pt)
const MARGIN_LEFT = 40;
const MARGIN_RIGHT = 40;
const MARGIN_TOP = 120;
const MARGIN_BOTTOM = 95;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;

const COLORS = {
  primary: "#000000",
  textDark: "#000000",
  textBody: "#000000",
  textMuted: "#000000",
  textLight: "#000000",
  textFooter: "#000000",
  border: "#b3b3b3",
  borderLight: "#cccccc",
  bgSoft: "#ffffff",
  success: "#000000",
  danger: "#000000",
};

function sanitizePdfText(value, fallback = "-") {
  if (value === null || value === undefined) return fallback;
  const raw = String(value);
  if (!raw.trim()) return fallback;

  // Normaliza caracteres fora do repertório WinAnsi comum para evitar glifos quebrados nas fontes padrão
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[\u2192\u2794]/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/[\u2713\u2714\u2705]/g, "[OK]")
    .replace(/[\u2717\u2718\u274C]/g, "[X]")
    .replace(/[\u25CF\u25AA\u2023]/g, "•")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF\u2013\u2014\u2022]/g, "")
    .trim();

  return normalized || fallback;
}

function toDateObj(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate();
  if (typeof value?.seconds === "number") return new Date(value.seconds * 1000);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateTime(value) {
  const dateObj = toDateObj(value);
  if (!dateObj) return sanitizePdfText(value);
  return dateObj.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

function formatDateFile(value) {
  const dateObj = toDateObj(value);
  if (!dateObj) return "";
  const dd = String(dateObj.getDate()).padStart(2, "0");
  const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
  const yyyy = dateObj.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function buildRelatorioPdfFilename(relatorio = {}) {
  const dados = relatorio?.dadosBasicos || {};
  const fin = relatorio?.finalizacaoInterna || {};
  const cleanMsan = String(dados.codigoMsan || "SN")
    .trim()
    .replace(/[^a-zA-Z0-9-_]/g, "_") || "SN";

  const dataArquivo =
    formatDateFile(fin.finalizadoEm) ||
    formatDateFile(dados.dataFim) ||
    formatDateFile(dados.dataInicio) ||
    "S-DATA";

  return `RSC_${cleanMsan}_${dataArquivo}.pdf`;
}

function isSafeHttpUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url.trim());
}

function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  return "other";
}

async function loadFontsAndTimbrado(pdf) {
  let fontRegular = "Helvetica";
  let fontBold = "Helvetica-Bold";
  let fontItalic = "Helvetica-Oblique";

  const tryRegisterFont = async (name, fileName) => {
    try {
      const fontPath = path.join(process.cwd(), "public", "fonts", fileName);
      const buffer = await readFile(fontPath);
      pdf.registerFont(name, buffer);
      return name;
    } catch {
      return null;
    }
  };

  fontRegular = (await tryRegisterFont("Montserrat", "Montserrat-Regular.ttf")) || fontRegular;
  fontBold = (await tryRegisterFont("Montserrat-Bold", "Montserrat-Bold.ttf")) || fontBold;
  fontItalic = (await tryRegisterFont("Montserrat-Italic", "Montserrat-Italic.ttf")) || fontItalic;

  let timbradoBuffer = null;
  try {
    const timbradoPath = path.join(process.cwd(), "public", "relatorios", "timbrado.png");
    timbradoBuffer = await readFile(timbradoPath);
  } catch {
    timbradoBuffer = null;
  }

  return { fontRegular, fontBold, fontItalic, timbradoBuffer };
}

async function fetchImageBufferForPdf(url) {
  if (!isSafeHttpUrl(url)) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "AESIR-PDF/2.0" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;

    const rawBuffer = Buffer.from(await res.arrayBuffer());
    if (rawBuffer.length === 0) return null;

    // Tenta normalizar orientação EXIF e converter WebP/outros formatos para JPEG usando sharp
    try {
      const sharpMod = await import("sharp");
      const sharp = sharpMod?.default || sharpMod;
      if (typeof sharp === "function") {
        return await sharp(rawBuffer)
          .rotate()
          .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 88 })
          .toBuffer();
      }
    } catch {
      // Fallback para buffer original caso sharp falhe ou não suporte o formato
    }

    const fmt = detectImageFormat(rawBuffer);
    if (fmt === "jpeg" || fmt === "png") {
      return rawBuffer;
    }
    return null;
  } catch {
    return null;
  }
}

function ensureSpace(pdf, neededHeight) {
  const maxY = pdf.page.height - MARGIN_BOTTOM;
  if (pdf.y + neededHeight > maxY) {
    pdf.addPage();
    return true;
  }
  return false;
}

function addSectionTitle(pdf, title, fontBold, minSpace = 42) {
  ensureSpace(pdf, minSpace);
  pdf.moveDown(0.35);
  const currentY = pdf.y;
  pdf.rect(MARGIN_LEFT, currentY, 4, 16).fill(COLORS.primary);
  pdf
    .fillColor(COLORS.textDark)
    .fontSize(12)
    .font(fontBold)
    .text(sanitizePdfText(title, "").toUpperCase(), MARGIN_LEFT + 12, currentY + 2, {
      width: CONTENT_WIDTH - 12,
    });
  pdf.moveDown(0.65);
}

function addHr(pdf, color = COLORS.borderLight, thickness = 1) {
  const y = pdf.y;
  pdf
    .strokeColor(color)
    .lineWidth(thickness)
    .moveTo(MARGIN_LEFT, y)
    .lineTo(pdf.page.width - MARGIN_RIGHT, y)
    .stroke();
  pdf.moveDown(0.5);
}

function drawKeyValueGrid(pdf, items, fonts) {
  const gapX = 18;
  const colWidth = (CONTENT_WIDTH - gapX) / 2;

  for (let i = 0; i < items.length; i += 2) {
    const left = items[i];
    const right = items[i + 1];

    const measureCell = (item) => {
      if (!item) return 0;
      pdf.font(fonts.fontBold).fontSize(8);
      const labelH = pdf.heightOfString(sanitizePdfText(item.label, ""), {
        width: colWidth,
      });
      pdf.font(fonts.fontRegular).fontSize(9.5);
      const valH = pdf.heightOfString(sanitizePdfText(item.value), {
        width: colWidth,
      });
      return labelH + valH + 12;
    };

    const rowHeight = Math.max(measureCell(left), measureCell(right), 28);
    ensureSpace(pdf, rowHeight);
    const startY = pdf.y;

    const drawCell = (item, x) => {
      if (!item) return;
      pdf
        .font(fonts.fontBold)
        .fontSize(8)
        .fillColor(COLORS.textMuted)
        .text(sanitizePdfText(item.label, "").toUpperCase(), x, startY, {
          width: colWidth,
        });
      const valY = pdf.y + 1;
      const valOptions = { width: colWidth };
      if (item.link && isSafeHttpUrl(item.link)) {
        valOptions.link = item.link;
        valOptions.underline = true;
      }
      pdf
        .font(item.bold ? fonts.fontBold : fonts.fontRegular)
        .fontSize(9.5)
        .fillColor(item.color || COLORS.textDark)
        .text(sanitizePdfText(item.value), x, valY, valOptions);
    };

    drawCell(left, MARGIN_LEFT);
    drawCell(right, MARGIN_LEFT + colWidth + gapX);

    pdf.y = startY + rowHeight;
  }
}

function drawFullWidthField(pdf, label, value, fonts, options = {}) {
  const textValue = sanitizePdfText(value);
  pdf.font(fonts.fontBold).fontSize(8);
  const labelH = pdf.heightOfString(sanitizePdfText(label, ""), {
    width: CONTENT_WIDTH,
  });
  pdf.font(fonts.fontRegular).fontSize(9.5);
  const valH = pdf.heightOfString(textValue, { width: CONTENT_WIDTH });
  const totalH = labelH + valH + 12;

  ensureSpace(pdf, totalH);
  const startY = pdf.y;

  pdf
    .font(fonts.fontBold)
    .fontSize(8)
    .fillColor(COLORS.textMuted)
    .text(sanitizePdfText(label, "").toUpperCase(), MARGIN_LEFT, startY, {
      width: CONTENT_WIDTH,
    });

  const valOpts = { width: CONTENT_WIDTH };
  if (options.link && isSafeHttpUrl(options.link)) {
    valOpts.link = options.link;
    valOpts.underline = true;
  }

  pdf
    .font(options.bold ? fonts.fontBold : fonts.fontRegular)
    .fontSize(9.5)
    .fillColor(options.color || COLORS.textDark)
    .text(textValue, MARGIN_LEFT, pdf.y + 1, valOpts);

  pdf.y = startY + totalH;
}

function drawTextBox(pdf, label, value, fonts, emptyText = "Sem observações.") {
  const bodyText = sanitizePdfText(value, emptyText);
  const paddingX = 10;
  const paddingY = 8;
  const innerWidth = CONTENT_WIDTH - paddingX * 2;

  pdf.font(fonts.fontRegular).fontSize(9);
  const textH = pdf.heightOfString(bodyText, { width: innerWidth, align: "left" });
  const boxH = Math.max(textH + paddingY * 2, 32);

  ensureSpace(pdf, boxH + 24);
  pdf
    .font(fonts.fontBold)
    .fontSize(8.5)
    .fillColor(COLORS.textMuted)
    .text(sanitizePdfText(label, ""), MARGIN_LEFT, pdf.y, {
      width: CONTENT_WIDTH,
    });
  pdf.moveDown(0.25);

  const boxY = pdf.y;
  pdf
    .roundedRect(MARGIN_LEFT, boxY, CONTENT_WIDTH, boxH, 4)
    .fillAndStroke(COLORS.bgSoft, COLORS.borderLight);

  pdf
    .font(value ? fonts.fontRegular : fonts.fontItalic)
    .fontSize(9)
    .fillColor(value ? COLORS.textBody : COLORS.textLight)
    .text(bodyText, MARGIN_LEFT + paddingX, boxY + paddingY, {
      width: innerWidth,
      align: "left",
    });

  pdf.y = boxY + boxH + 10;
}

async function drawPhotoGrid(pdf, photos, fonts) {
  if (!photos.length) return;

  const gapX = 16;
  const colWidth = (CONTENT_WIDTH - gapX) / 2;
  const imgHeight = 160;

  // Baixa e normaliza todas as imagens da fase em paralelo
  const loaded = await Promise.all(
    photos.map(async (item) => ({
      ...item,
      buffer: await fetchImageBufferForPdf(item.url),
    }))
  );

  for (let i = 0; i < loaded.length; i += 2) {
    const left = loaded[i];
    const right = loaded[i + 1];

    const measureCaption = (item) => {
      if (!item) return 0;
      pdf.font(fonts.fontBold).fontSize(9);
      let h =
        pdf.heightOfString(sanitizePdfText(item.label, ""), {
          width: colWidth,
        }) + 10;
      if (item.sublabel) {
        pdf.font(fonts.fontRegular).fontSize(8);
        h +=
          pdf.heightOfString(sanitizePdfText(item.sublabel, ""), {
            width: colWidth,
          }) + 4;
      }
      return h;
    };

    const totalRowHeight =
      imgHeight + Math.max(measureCaption(left), measureCaption(right)) + 16;
    ensureSpace(pdf, totalRowHeight);
    const rowY = pdf.y;

    const drawSingle = (item, x) => {
      if (!item) return;

      pdf
        .rect(x, rowY, colWidth, imgHeight)
        .fillAndStroke(COLORS.bgSoft, COLORS.border);

      let drewImage = false;
      if (item.buffer) {
        try {
          pdf.image(item.buffer, x + 2, rowY + 2, {
            fit: [colWidth - 4, imgHeight - 4],
            align: "center",
            valign: "center",
          });
          drewImage = true;
        } catch {
          drewImage = false;
        }
      }

      if (!drewImage) {
        pdf
          .font(fonts.fontItalic)
          .fontSize(9)
          .fillColor(COLORS.textLight)
          .text("Imagem indisponível", x, rowY + imgHeight / 2 - 5, {
            width: colWidth,
            align: "center",
          });
      }

      let captionY = rowY + imgHeight + 6;
      pdf
        .font(fonts.fontBold)
        .fontSize(9)
        .fillColor(COLORS.textDark)
        .text(sanitizePdfText(item.label, ""), x, captionY, {
          width: colWidth,
          align: "left",
        });
      captionY = pdf.y + 1;

      if (item.sublabel) {
        pdf
          .font(fonts.fontRegular)
          .fontSize(8)
          .fillColor(item.sublabelColor || COLORS.textLight)
          .text(sanitizePdfText(item.sublabel, ""), x, captionY, {
            width: colWidth,
            align: "left",
          });
      }
    };

    drawSingle(left, MARGIN_LEFT);
    drawSingle(right, MARGIN_LEFT + colWidth + gapX);

    pdf.y = rowY + totalRowHeight;
  }
}

export async function buildRelatorioManutencaoPdfBuffer(relatorio = {}) {
  const dados = relatorio?.dadosBasicos || {};
  const campo = relatorio?.preenchimentoCampo || null;
  const fin = relatorio?.finalizacaoInterna || null;
  const schema = Array.isArray(relatorio?.schema) ? relatorio.schema : [];

  const pdf = new PDFDocument({
    size: "A4",
    margins: {
      top: MARGIN_TOP,
      bottom: MARGIN_BOTTOM,
      left: MARGIN_LEFT,
      right: MARGIN_RIGHT,
    },
    bufferPages: true,
    autoFirstPage: false,
    info: {
      Title: sanitizePdfText(
        `Relatório de Manutenção - ${dados.siteNome || dados.codigoMsan || "Site"}`,
        "Relatório de Manutenção"
      ),
      Author: "ODEEN - AESIR 2.0",
    },
  });

  const chunks = [];
  pdf.on("data", (chunk) => chunks.push(chunk));
  const endPromise = new Promise((resolve, reject) => {
    pdf.on("end", resolve);
    pdf.on("error", reject);
  });

  const fonts = await loadFontsAndTimbrado(pdf);
  pdf.font(fonts.fontRegular);

  // Aplica o papel timbrado como background de todas as páginas adicionadas
  pdf.on("pageAdded", () => {
    if (fonts.timbradoBuffer) {
      try {
        pdf.image(fonts.timbradoBuffer, 0, 0, {
          width: pdf.page.width,
          height: pdf.page.height,
        });
      } catch {
        // Segue sem timbrado caso haja erro na renderização da imagem
      }
    }
  });

  // ==========================================
  // PÁGINA 1 — CAPA
  // ==========================================
  pdf.addPage();
  pdf.y = 240;

  pdf
    .font(fonts.fontBold)
    .fontSize(26)
    .fillColor(COLORS.textDark)
    .text("Relatório de Manutenção", MARGIN_LEFT, pdf.y, {
      width: CONTENT_WIDTH,
      align: "center",
    });

  pdf.moveDown(0.5);

  const siteTitulo = [
    dados.siteNome ? sanitizePdfText(dados.siteNome, "") : "",
    dados.codigoMsan ? `MSAN: ${sanitizePdfText(dados.codigoMsan, "")}` : "",
  ]
    .filter(Boolean)
    .join("  •  ");

  if (siteTitulo) {
    pdf
      .font(fonts.fontRegular)
      .fontSize(14)
      .fillColor(COLORS.textBody)
      .text(siteTitulo, MARGIN_LEFT, pdf.y, {
        width: CONTENT_WIDTH,
        align: "center",
      });
  }

  if (dados.tipoServico) {
    pdf.moveDown(0.45);
    pdf
      .font(fonts.fontBold)
      .fontSize(10)
      .fillColor(COLORS.primary)
      .text(sanitizePdfText(dados.tipoServico, "").toUpperCase(), MARGIN_LEFT, pdf.y, {
        width: CONTENT_WIDTH,
        align: "center",
        characterSpacing: 1,
      });
  }

  pdf.moveDown(1.2);
  const barWidth = 80;
  pdf
    .rect((pdf.page.width - barWidth) / 2, pdf.y, barWidth, 3)
    .fill(COLORS.primary);

  // Bloco inferior de resumo da capa (acima da barra/logo do timbrado)
  const coverBoxY = pdf.page.height - 220;
  const coverBoxH = 110;
  pdf
    .roundedRect(MARGIN_LEFT + 30, coverBoxY, CONTENT_WIDTH - 60, coverBoxH, 6)
    .fillAndStroke(COLORS.bgSoft, COLORS.borderLight);

  const coverLines = [
    { label: "Cliente", value: relatorio.clienteNome || "-" },
    { label: "Endereço", value: dados.enderecoSite || "-" },
    { label: "Prestador", value: dados.prestadorNome || "-" },
    {
      label: "Período de Execução",
      value: `${formatDateTime(dados.dataInicio)}  até  ${formatDateTime(dados.dataFim)}`,
    },
    {
      label: "Concluído em",
      value: formatDateTime(fin?.finalizadoEm),
    },
  ];

  let lineY = coverBoxY + 14;
  for (const item of coverLines) {
    pdf
      .font(fonts.fontBold)
      .fontSize(9)
      .fillColor(COLORS.textMuted)
      .text(`${sanitizePdfText(item.label, "")}: `, MARGIN_LEFT + 46, lineY, {
        width: CONTENT_WIDTH - 92,
        continued: true,
      })
      .font(fonts.fontRegular)
      .fillColor(COLORS.textDark)
      .text(sanitizePdfText(item.value), {
        lineBreak: true,
      });
    lineY = pdf.y + 3;
  }

  // ==========================================
  // PÁGINA 2 — DADOS GERAIS DO SITE
  // ==========================================
  pdf.addPage();
  addSectionTitle(pdf, "Dados Gerais do Site", fonts.fontBold);

  pdf
    .font(fonts.fontBold)
    .fontSize(11)
    .fillColor(COLORS.textMuted)
    .text(
      sanitizePdfText(
        `${dados.siteNome || "Site"} — MSAN ${dados.codigoMsan || "S/N"}`,
        "-"
      ),
      MARGIN_LEFT,
      pdf.y,
      { width: CONTENT_WIDTH }
    );
  pdf.moveDown(0.75);

  const dadosGrid = [
    { label: "Site", value: dados.siteNome, bold: true },
    { label: "Cliente", value: relatorio.clienteNome },
    { label: "Código MSAN", value: dados.codigoMsan, bold: true, color: COLORS.primary },
    { label: "Qtd. de MSANs", value: Number.isFinite(Number(dados.qtdMsan)) ? String(dados.qtdMsan) : "-" },
    { label: "Prestador", value: dados.prestadorNome },
    { label: "Detentora", value: dados.detentoraSite },
    { label: "Tipo de Serviço", value: dados.tipoServico },
    { label: "Sub-Status", value: dados.subStatus },
    { label: "Gabinete (OPPS)", value: dados.tipoGabinete },
    { label: "Tipo de Rede", value: dados.tipoRede },
    { label: "CA Utilizado", value: dados.caUtilizado || "Sem CA" },
    { label: "Houve Alterações (Abertura)", value: dados["houveAlterações"] || dados.houveAlteracoes },
    { label: "Contém Gradil", value: dados.contemGradil ? "Sim" : "Não" },
    { label: "Grade GPON", value: dados.gradeGpon ? "Sim" : "Não" },
    { label: "Criado por", value: relatorio.criadoPorNome },
    { label: "Criado em", value: formatDateTime(relatorio.criadoEm) },
  ];

  drawKeyValueGrid(pdf, dadosGrid, fonts);
  pdf.moveDown(0.25);

  drawFullWidthField(pdf, "Endereço do Site", dados.enderecoSite, fonts);

  if (isSafeHttpUrl(dados.linkMaps)) {
    drawFullWidthField(pdf, "Localização (Google Maps)", dados.linkMaps, fonts, {
      link: dados.linkMaps,
      color: COLORS.primary,
    });
  } else {
    drawFullWidthField(pdf, "Localização (Google Maps)", "-", fonts);
  }

  pdf.moveDown(0.25);
  addHr(pdf);

  pdf
    .font(fonts.fontBold)
    .fontSize(9)
    .fillColor(COLORS.textMuted)
    .text("PERÍODO DE EXECUÇÃO", MARGIN_LEFT, pdf.y, { width: CONTENT_WIDTH });
  pdf.moveDown(0.35);

  drawKeyValueGrid(
    pdf,
    [
      { label: "Data Início", value: formatDateTime(dados.dataInicio) },
      { label: "Data das Fotos", value: formatDateTime(dados.dataFotos) },
      { label: "Data Fim", value: formatDateTime(dados.dataFim) },
    ],
    fonts
  );

  if (campo) {
    pdf.moveDown(0.4);
    addHr(pdf);
    pdf
      .font(fonts.fontBold)
      .fontSize(9)
      .fillColor(COLORS.textMuted)
      .text("REGISTRO DE PREENCHIMENTO EM CAMPO", MARGIN_LEFT, pdf.y, {
        width: CONTENT_WIDTH,
      });
    pdf.moveDown(0.35);

    drawKeyValueGrid(
      pdf,
      [
        { label: "Enviado em", value: formatDateTime(campo.preenchidoEm) },
        { label: "Modo do dispositivo", value: campo.dispositivoModo || "campo" },
      ],
      fonts
    );

    const loc = campo.localizacaoCapturada;
    if (loc && (loc.enderecoExtenso || (loc.latitude != null && loc.longitude != null))) {
      const coords =
        loc.latitude != null && loc.longitude != null
          ? `${Number(loc.latitude).toFixed(6)}, ${Number(loc.longitude).toFixed(6)}`
          : "";
      const locTexto = [loc.enderecoExtenso, coords ? `(${coords})` : ""]
        .filter(Boolean)
        .join(" ");
      drawFullWidthField(pdf, "Localização capturada", locTexto, fonts);
    }
  }

  // ==========================================
  // PÁGINA 3+ — PREENCHIMENTO DE CAMPO
  // ==========================================
  if (campo && schema.length > 0) {
    pdf.addPage();

    for (const fase of schema) {
      const respFase = campo.fases?.[fase.id] || {};
      addSectionTitle(pdf, fase.titulo || "Fase", fonts.fontBold, 115);

      if (fase.subtitulo) {
        ensureSpace(pdf, 20);
        pdf
          .font(fonts.fontItalic)
          .fontSize(8.5)
          .fillColor(COLORS.textLight)
          .text(sanitizePdfText(fase.subtitulo, ""), MARGIN_LEFT, pdf.y, {
            width: CONTENT_WIDTH,
          });
        pdf.moveDown(0.5);
      }

      const phasePhotos = [];

      for (const c of fase.campos || []) {
        const val = respFase[c.id];

        if (c.tipo === "checklist_buttons") {
          const itens = Array.isArray(val) ? val : [];
          ensureSpace(pdf, 28);
          pdf
            .font(fonts.fontBold)
            .fontSize(9)
            .fillColor(COLORS.textDark)
            .text(sanitizePdfText(c.label, ""), MARGIN_LEFT, pdf.y, {
              width: CONTENT_WIDTH,
            });
          pdf.moveDown(0.25);

          if (itens.length === 0) {
            pdf
              .font(fonts.fontItalic)
              .fontSize(8.5)
              .fillColor(COLORS.textLight)
              .text("Nenhum item marcado.", MARGIN_LEFT, pdf.y, {
                width: CONTENT_WIDTH,
              });
            pdf.moveDown(0.5);
          } else {
            const gapX = 16;
            const colWidth = (CONTENT_WIDTH - gapX) / 2;
            for (let i = 0; i < itens.length; i += 2) {
              const left = itens[i];
              const right = itens[i + 1];
              ensureSpace(pdf, 16);
              const rowY = pdf.y;

              pdf
                .font(fonts.fontRegular)
                .fontSize(8.8)
                .fillColor(COLORS.textBody)
                .text(`•  ${sanitizePdfText(left, "")}`, MARGIN_LEFT + 6, rowY, {
                  width: colWidth - 6,
                });
              const hLeft = pdf.y - rowY;

              let hRight = 0;
              if (right) {
                pdf
                  .font(fonts.fontRegular)
                  .fontSize(8.8)
                  .fillColor(COLORS.textBody)
                  .text(
                    `•  ${sanitizePdfText(right, "")}`,
                    MARGIN_LEFT + colWidth + gapX + 6,
                    rowY,
                    { width: colWidth - 6 }
                  );
                hRight = pdf.y - rowY;
              }
              pdf.y = rowY + Math.max(hLeft, hRight, 14) + 2;
            }
            pdf.moveDown(0.5);
          }
          continue;
        }

        if (c.tipo === "textarea") {
          drawTextBox(pdf, c.label, val, fonts, "Sem observações.");
          continue;
        }

        const hasPossui = typeof val?.possui === "boolean";
        const hasPhoto = Boolean(val?.foto?.url);
        const hasVideo = Boolean(val?.video?.url);

        if (hasPhoto) {
          phasePhotos.push({
            label: c.label,
            url: val.foto.url,
            sublabel: hasPossui ? `Resposta: ${val.possui ? "Sim" : "Não"}` : "",
            sublabelColor: val?.possui ? COLORS.success : COLORS.textLight,
          });
        } else if (hasPossui) {
          ensureSpace(pdf, 20);
          const rowY = pdf.y;
          pdf
            .font(fonts.fontBold)
            .fontSize(8.8)
            .fillColor(COLORS.textBody)
            .text(`${sanitizePdfText(c.label, "")}: `, MARGIN_LEFT, rowY, {
              width: CONTENT_WIDTH,
              continued: true,
            })
            .font(fonts.fontBold)
            .fillColor(val.possui ? COLORS.success : COLORS.textLight)
            .text(val.possui ? "Sim" : "Não");
          pdf.moveDown(0.35);
        }

        if (hasVideo) {
          ensureSpace(pdf, 22);
          pdf
            .font(fonts.fontItalic)
            .fontSize(8.2)
            .fillColor(COLORS.primary)
            .text(
              `* Evidência em vídeo registrada para "${sanitizePdfText(c.label, "")}" (disponível na visualização web do AESIR).`,
              MARGIN_LEFT,
              pdf.y,
              {
                width: CONTENT_WIDTH,
                link: isSafeHttpUrl(val.video.url) ? val.video.url : undefined,
                underline: isSafeHttpUrl(val.video.url),
              }
            );
          pdf.moveDown(0.45);
        }
      }

      if (phasePhotos.length > 0) {
        pdf.moveDown(0.25);
        await drawPhotoGrid(pdf, phasePhotos, fonts);
      }

      pdf.moveDown(0.5);
    }
  }

  // ==========================================
  // SEÇÃO FINAL — FINALIZAÇÃO INTERNA E ASSINATURA
  // ==========================================
  if (fin) {
    ensureSpace(pdf, 380);
    addSectionTitle(pdf, "Finalização Interna e Encerramento", fonts.fontBold, 120);

    const finGrid = [
      { label: "Origem", value: fin.origem || "-" },
      {
        label: "Nota do Serviço",
        value: Number.isFinite(Number(fin.nota)) ? `${Number(fin.nota)} / 10` : "-",
        bold: true,
        color: COLORS.primary,
      },
      {
        label: "Houve Alterações?",
        value: fin.houveAlteracoes ? "Sim" : "Não",
      },
      {
        label: "Concluído por",
        value: fin.finalizadoPor || "-",
      },
    ];

    drawKeyValueGrid(pdf, finGrid, fonts);

    if (Array.isArray(fin.duplaValidacao) && fin.duplaValidacao.length > 0) {
      drawFullWidthField(
        pdf,
        "Dupla Validação",
        fin.duplaValidacao.join("  •  "),
        fonts
      );
    }

    const alteracoesTxt = fin["alterações"] || fin.alteracoes || "";
    if (fin.houveAlteracoes && alteracoesTxt) {
      drawTextBox(pdf, "Alterações Realizadas", alteracoesTxt, fonts, "-");
    }

    if (fin.observacoes) {
      drawTextBox(pdf, "Observações", fin.observacoes, fonts, "-");
    }

    if (fin.melhorias) {
      drawTextBox(pdf, "Melhorias", fin.melhorias, fonts, "-");
    }

    // Bloco de Assinatura Eletrônica ancorado no rodapé da última página
    const signBlockHeight = 60;
    const signY = pdf.page.height - MARGIN_BOTTOM - signBlockHeight;
    if (pdf.y + 18 > signY) {
      pdf.addPage();
    }
    pdf.y = signY;

    const signLineWidth = 220;
    const signStartX = (pdf.page.width - signLineWidth) / 2;
    pdf
      .strokeColor("#000000")
      .lineWidth(1)
      .moveTo(signStartX, pdf.y)
      .lineTo(signStartX + signLineWidth, pdf.y)
      .stroke();

    pdf.moveDown(0.45);
    pdf
      .font(fonts.fontBold)
      .fontSize(8.5)
      .fillColor("#000000")
      .text("ASSINATURA ELETRÔNICA", MARGIN_LEFT, pdf.y, {
        width: CONTENT_WIDTH,
        align: "center",
      });
    pdf.moveDown(0.2);
    pdf
      .font(fonts.fontRegular)
      .fontSize(8.5)
      .fillColor("#000000")
      .text(
        `Finalizado por: ${sanitizePdfText(fin.finalizadoPor)}`,
        MARGIN_LEFT,
        pdf.y,
        { width: CONTENT_WIDTH, align: "center" }
      );
    pdf.text(
      `Data: ${formatDateTime(fin.finalizadoEm)}`,
      MARGIN_LEFT,
      pdf.y,
      { width: CONTENT_WIDTH, align: "center" }
    );
  }

  // ==========================================
  // RODAPÉ COM PAGINAÇÃO (PÁGINAS 2..N)
  // ==========================================
  const range = pdf.bufferedPageRange();
  const totalContentPages = Math.max(1, range.count - 1);

  for (let i = range.start; i < range.start + range.count; i++) {
    if (i === range.start) continue; // Pula numeração na capa

    pdf.switchToPage(i);
    const oldBottomMargin = pdf.page.margins.bottom;
    pdf.page.margins.bottom = 0;

    // Posicionado acima da barra horizontal e logo ODEEN do timbrado.png
    const lineY = pdf.page.height - 82;
    pdf
      .strokeColor(COLORS.borderLight)
      .lineWidth(0.75)
      .moveTo(MARGIN_LEFT, lineY)
      .lineTo(pdf.page.width - MARGIN_RIGHT, lineY)
      .stroke();

    pdf
      .font(fonts.fontRegular)
      .fontSize(7.5)
      .fillColor(COLORS.textFooter)
      .text(
        `Gerado automaticamente via AESIR  •  Página ${i - range.start} de ${totalContentPages}`,
        MARGIN_LEFT,
        pdf.page.height - 76,
        { width: CONTENT_WIDTH, align: "center" }
      );

    pdf.page.margins.bottom = oldBottomMargin;
  }

  pdf.end();
  await endPromise;

  return Buffer.concat(chunks);
}
