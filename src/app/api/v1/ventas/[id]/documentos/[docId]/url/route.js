import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwner } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import { createSaleDocumentSignedUrl } from "@/server/services/documentos";

const idSchema = z.string().uuid();

export async function GET(_request, { params }) {
  try {
    const { supabase } = await requireOwner();
    const { id, docId } = await params;
    if (!idSchema.safeParse(id).success || !idSchema.safeParse(docId).success) {
      throw new AppError(400, "VALIDATION_ERROR", "Los identificadores de venta o documento no son válidos.");
    }

    const data = await createSaleDocumentSignedUrl(supabase, id, docId);
    return NextResponse.json({ data }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
