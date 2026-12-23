import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { adminStorage } from "@/lib/firebase";
import { isSameOrigin } from "@/lib/security";
import {
  NF_ALLOWED_MIME_TYPES,
  NF_MAX_SIZE_BYTES,
  PAGAMENTO_ORIGENS,
  isValidPagamentoOrigem,
  toTrimmedString,
} from "@/lib/pagamentos";
import {
  authorizeOrigemAccess,
  listPagamentosPorReferencia,
  resolveOrigemContext,
} from "@/lib/pagamentos-server";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp", ".xml"]);

function sanitizeFileName(name) {
  if (typeof name !== "string" || !name.trim()) return "nota_fiscal";
  return name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
}

function getFileExtension(name) {
  const clean = typeof name === "string" ? name.trim().toLowerCase() : "";
  const idx = clean.lastIndexOf(".");
  return idx >= 0 ? clean.slice(idx) : "";
}

// POST /api/pagamentos/upload-nf (multipart/form-data: file, origem, referenciaId)
export async function POST(request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json(
        { code: "FORBIDDEN", error: "Origem da requisição não autorizada." },
        { status: 403 }
      );
    }

    if (!adminStorage) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de Storage indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const formData = await request.formData();
    const origem = toTrimmedString(String(formData.get("origem") || ""));
    const referenciaId = toTrimmedString(
      String(formData.get("referenciaId") || "")
    );
    const file = formData.get("file");

    if (!isValidPagamentoOrigem(origem)) {
      return NextResponse.json(
        { code: "INVALID_ORIGIN", error: "Origem do pagamento inválida." },
        { status: 400 }
      );
    }

    const auth = await authorizeOrigemAccess(request, origem);
    if (!auth.ok) return auth.response;

    if (!referenciaId) {
      return NextResponse.json(
        {
          code: "INVALID_INPUT",
          error: "Identificador de referência é obrigatório.",
        },
        { status: 400 }
      );
    }

    if (!file || typeof file.arrayBuffer !== "function" || file.size <= 0) {
      return NextResponse.json(
        { code: "INVALID_INPUT", error: "Selecione um arquivo válido de Nota Fiscal." },
        { status: 400 }
      );
    }

    if (file.size > NF_MAX_SIZE_BYTES) {
      return NextResponse.json(
        {
          code: "FILE_TOO_LARGE",
          error: "O arquivo da Nota Fiscal excede o limite máximo de 15 MB.",
        },
        { status: 400 }
      );
    }

    const mime = String(file.type || "").toLowerCase().trim();
    const ext = getFileExtension(file.name);
    const mimeOk = mime && NF_ALLOWED_MIME_TYPES.includes(mime);
    const extOk = ext && ALLOWED_EXTENSIONS.has(ext);

    if (!mimeOk && !extOk) {
      return NextResponse.json(
        {
          code: "INVALID_FILE_TYPE",
          error:
            "Formato não permitido. Envie a Nota Fiscal em PDF, JPG, PNG, WebP ou XML.",
        },
        { status: 400 }
      );
    }

    // Verifica se o registro existe e permite envio de pagamento no estado atual
    const contextRes = await resolveOrigemContext({ origem, referenciaId });
    if (!contextRes.ok) {
      return NextResponse.json(
        { code: contextRes.code, error: contextRes.error },
        { status: contextRes.status }
      );
    }

    if (origem === PAGAMENTO_ORIGENS.RELATORIO_MANUTENCAO) {
      if (contextRes.status !== "campoPreenchido") {
        return NextResponse.json(
          {
            code: "INVALID_STATE",
            error:
              "O envio de Nota Fiscal só é permitido durante a finalização interna de relatórios com campo preenchido.",
          },
          { status: 400 }
        );
      }
      const existing = await listPagamentosPorReferencia({
        origem,
        referenciaId,
      });
      if (existing.length >= 1) {
        return NextResponse.json(
          {
            code: "PAYMENT_LIMIT_REACHED",
            error: "Este relatório já possui pagamento registrado.",
          },
          { status: 409 }
        );
      }
    } else if (contextRes.isClosed && !contextRes.pagamentoLiberado) {
      return NextResponse.json(
        {
          code: "RECORD_CLOSED_PAYMENT_LOCKED",
          error:
            "Registro encerrado sem liberação de pagamento. Solicite a liberação a um gestor antes de anexar a Nota Fiscal.",
        },
        { status: 403 }
      );
    }

    const bucketName = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    const bucket = bucketName
      ? adminStorage.bucket(bucketName)
      : adminStorage.bucket();

    const safeName = sanitizeFileName(file.name || "nota_fiscal.pdf");
    const safeRef = sanitizeFileName(referenciaId);
    const storagePath = `pagamentos/notas-fiscais/${origem}/${safeRef}/${Date.now()}_${safeName}`;
    const downloadToken = randomUUID();
    const contentType = mime || "application/octet-stream";
    const buffer = Buffer.from(await file.arrayBuffer());

    const fileRef = bucket.file(storagePath);
    await fileRef.save(buffer, {
      resumable: false,
      contentType,
      metadata: {
        contentType,
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
          origem,
          referenciaId,
          uploadedByUid: auth.access.uid,
          originalName: file.name || safeName,
        },
      },
    });

    const encodedPath = encodeURIComponent(storagePath);
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;

    return NextResponse.json(
      {
        success: true,
        notaFiscal: {
          nome: file.name || safeName,
          tipo: contentType,
          tamanho: file.size,
          storagePath,
          url,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[PAGAMENTOS_UPLOAD_NF_POST]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Não foi possível enviar a Nota Fiscal para o Storage.",
      },
      { status: 500 }
    );
  }
}
