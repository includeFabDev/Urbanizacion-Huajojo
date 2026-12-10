import { NextResponse } from "next/server";
import { z } from "zod";
import { uploadSaleDocumentSchema } from "@/features/ventas/schemas";
import { requireOwner } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import {
  querySaleDocuments,
  uploadSaleDocument,
} from "@/server/services/documentos";

const idSchema = z.string().uuid();

export async function GET(_request, { params }) {
  try {
    const { supabase } = await requireOwner();
    const { id } = await params;
    if (!idSchema.safeParse(id).success) {
      throw new AppError(400, "VALIDATION_ERROR", "El identificador de venta no es válido.");
    }

    const data = await querySaleDocuments(supabase, id);
    return NextResponse.json({ data }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request, { params }) {
  try {
    const { supabase } = await requireOwner();
    const { id } = await params;
    if (!idSchema.safeParse(id).success) {
      throw new AppError(400, "VALIDATION_ERROR", "El identificador de venta no es válido.");
    }

    let form;
    try {
      form = await request.formData();
    } catch {
      throw new AppError(400, "INVALID_MULTIPART", "Envía el documento como multipart/form-data.");
    }

    const parsed = uploadSaleDocumentSchema.safeParse({
      tipo: form.get("tipo"),
      archivo: form.get("archivo"),
    });
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Selecciona un tipo de documento y un archivo PDF válido de hasta 10 MB.",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      );
    }

    const data = await uploadSaleDocument(supabase, id, parsed.data);
    return NextResponse.json({ data }, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
