import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewSaleDocumentSchema } from "@/features/ventas/schemas";
import { requireOwner } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import { updateSaleDocumentReview } from "@/server/services/documentos";
import { readJsonBody } from "@/server/api/request";

const idSchema = z.string().uuid();

export async function PATCH(request, { params }) {
  try {
    const { supabase } = await requireOwner();
    const { id, docId } = await params;
    if (!idSchema.safeParse(id).success || !idSchema.safeParse(docId).success) {
      throw new AppError(400, "VALIDATION_ERROR", "Los identificadores de venta o documento no son válidos.");
    }

    const parsed = reviewSaleDocumentSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Revisa el estado y las observaciones de la revisión.",
        parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      );
    }

    const data = await updateSaleDocumentReview(supabase, id, docId, parsed.data);
    return NextResponse.json({ data }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
