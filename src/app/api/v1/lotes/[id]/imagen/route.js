import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLotPlanManager } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import { deleteLoteImage, replaceLoteImage } from "@/server/services/lotes";

const idSchema = z.string().uuid();

async function getValidLoteId(params) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) {
    throw new AppError(400, "INVALID_ID", "El identificador del lote no es válido.");
  }
  return id;
}

export async function POST(request, { params }) {
  try {
    const { supabase } = await requireLotPlanManager();
    const id = await getValidLoteId(params);
    let form;
    try {
      form = await request.formData();
    } catch {
      throw new AppError(400, "INVALID_FORM_DATA", "Envía la imagen como formulario multipart.");
    }

    const file = form.get("imagen");
    if (!file || typeof file.arrayBuffer !== "function") {
      throw new AppError(400, "IMAGE_REQUIRED", "Selecciona la imagen del lote que deseas cargar.");
    }
    const data = await replaceLoteImage(supabase, id, file);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { supabase } = await requireLotPlanManager();
    const id = await getValidLoteId(params);
    const data = await deleteLoteImage(supabase, id);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
