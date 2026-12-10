import "server-only";
import { randomUUID } from "node:crypto";
import { getMinutaRequirements } from "@/features/ventas/document-rules";
import { isValidPdfFile } from "@/features/ventas/pdf-validation";
import { AppError, mapSupabaseError } from "@/server/errors";
import { querySale } from "@/server/services/ventas";
import {
  listSaleDocuments,
  reviewSaleDocument as persistSaleDocumentReview,
  saveSaleDocument,
} from "@/server/repositories/documentos";

const bucketName = "documentos-venta";
const signedUrlTtlSeconds = 300;

function throwOnDatabaseError(error) {
  if (!error) return;
  const mapped = mapSupabaseError(error);
  if (mapped) throw mapped;
  throw new AppError(503, "DATA_UNAVAILABLE", "No fue posible consultar los documentos de la venta.");
}

function sanitizeFileName(name) {
  const basename = String(name).split(/[\\/]/).pop() || "";
  const stem = basename.replace(/\.pdf$/i, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 100);
  return `${stem || "documento"}.pdf`;
}

async function assertValidPdf(file) {
  if (!await isValidPdfFile(file)) {
    throw new AppError(422, "INVALID_PDF", "El archivo no contiene una estructura PDF válida.");
  }
}

export async function querySaleDocuments(supabase, saleId) {
  const result = await listSaleDocuments(supabase, saleId);
  throwOnDatabaseError(result.error);
  return Array.isArray(result.data) ? result.data : [];
}

export async function uploadSaleDocument(supabase, saleId, input) {
  await assertValidPdf(input.archivo);
  await assertSaleDocumentPreconditions(supabase, saleId, input.tipo);

  const safeName = sanitizeFileName(input.archivo.name);
  const storagePath = `ventas/${saleId}/${input.tipo}/${Date.now()}-${randomUUID()}-${safeName}`;
  const storage = supabase.storage.from(bucketName);
  const upload = await storage.upload(storagePath, input.archivo, {
    cacheControl: "300",
    contentType: "application/pdf",
    upsert: false,
  });

  if (upload.error) {
    throw new AppError(503, "DOCUMENT_STORAGE_UNAVAILABLE", "No fue posible almacenar el PDF. Inténtalo nuevamente.");
  }

  const result = await saveSaleDocument(
    supabase,
    saleId,
    input.tipo,
    storagePath,
    safeName,
  );

  if (result.error) {
    const cleanup = await storage.remove([storagePath]);
    if (cleanup.error) {
      throw new AppError(
        503,
        "DOCUMENT_UPLOAD_ROLLBACK_FAILED",
        "No se pudo registrar el documento y el archivo temporal no pudo limpiarse; solicita revisión técnica.",
      );
    }
    throwOnDatabaseError(result.error);
  }

  const document = result.data?.document;
  if (!document?.id) {
    const cleanup = await storage.remove([storagePath]);
    if (cleanup.error) {
      throw new AppError(
        503,
        "DOCUMENT_UPLOAD_ROLLBACK_FAILED",
        "La respuesta de registro fue inválida y el archivo temporal no pudo limpiarse.",
      );
    }
    throw new AppError(503, "DOCUMENT_REGISTRATION_UNAVAILABLE", "No se confirmó el registro del documento.");
  }

  let cleanupWarning;
  const previousPath = result.data.previous_storage_path;
  if (previousPath && previousPath !== storagePath) {
    const cleanup = await storage.remove([previousPath]);
    if (cleanup.error) {
      cleanupWarning = "La nueva versión quedó registrada, pero no se pudo eliminar el archivo reemplazado.";
    }
  }

  return {
    ...document,
    ...(cleanupWarning ? { cleanup_warning: cleanupWarning } : {}),
  };
}

async function assertSaleDocumentPreconditions(supabase, saleId, tipo) {
  let sale;
  try {
    sale = await querySale(supabase, saleId);
  } catch (error) {
    if (tipo === "minuta" && error instanceof AppError && error.code === "NOT_FOUND") {
      throw new AppError(409, "MINUTA_SALE_NOT_FOUND", "No se puede emitir una minuta sin una venta existente.");
    }
    throw error;
  }

  if (sale.estado === "cancelada") {
    throw new AppError(409, "SALE_DOCUMENT_CANCELED", "No se pueden adjuntar documentos a una venta cancelada.");
  }

  if (tipo !== "minuta") return;
  const requirements = getMinutaRequirements(sale, await querySaleDocuments(supabase, saleId));
  if (!requirements.saldoCero) {
    throw new AppError(
      409,
      "MINUTA_REQUIRES_SETTLED_SALE",
      "La minuta requiere que la venta esté totalmente pagada y con saldo cero.",
    );
  }
  if (!requirements.documentoPrivadoAprobado) {
    throw new AppError(
      409,
      "MINUTA_REQUIRES_APPROVED_PRIVATE_DOCUMENT",
      "Aprueba primero el documento privado de compraventa.",
    );
  }
}

export async function updateSaleDocumentReview(supabase, saleId, documentId, input) {
  const result = await persistSaleDocumentReview(supabase, saleId, documentId, input);
  throwOnDatabaseError(result.error);
  return result.data;
}

export async function createSaleDocumentSignedUrl(supabase, saleId, documentId) {
  const documents = await querySaleDocuments(supabase, saleId);
  const document = documents.find((item) => item.id === documentId);
  if (!document) throw new AppError(404, "NOT_FOUND", "No se encontró el documento solicitado.");
  if (!document.storage_path) {
    throw new AppError(404, "DOCUMENT_FILE_NOT_FOUND", "El documento no tiene un archivo almacenado.");
  }

  const { data, error } = await supabase.storage
    .from(bucketName)
    .createSignedUrl(document.storage_path, signedUrlTtlSeconds);
  if (error || !data?.signedUrl) {
    throw new AppError(503, "DOCUMENT_URL_UNAVAILABLE", "No fue posible generar el enlace temporal del documento.");
  }

  return {
    url: data.signedUrl,
    expires_in: signedUrlTtlSeconds,
    nombre_archivo: document.nombre_archivo,
  };
}
