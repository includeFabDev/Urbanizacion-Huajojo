import { NextResponse } from "next/server";
import { updateUrbanizationLegalDataSchema } from "@/features/ventas/schemas";
import { readJsonBody, validationError } from "@/server/api/request";
import { requireOwner } from "@/server/auth/authorization";
import { apiErrorResponse } from "@/server/errors";
import { saveActiveUrbanizationLegalData } from "@/server/services/urbanizaciones";

export async function PATCH(request) {
  try {
    const { supabase } = await requireOwner();
    const body = await readJsonBody(request);
    const parsed = updateUrbanizationLegalDataSchema.safeParse(body);
    if (!parsed.success) {
      throw validationError(parsed.error.issues, "Revisa los datos legales de la urbanización.");
    }

    const data = await saveActiveUrbanizationLegalData(supabase, parsed.data);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
