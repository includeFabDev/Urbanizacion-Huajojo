import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabasePublicServerClient } from "@/lib/supabase/public-server";
import { requireLotPlanManager } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import {
  queryUrbanizacionPlanos,
  saveUrbanizacionPlano,
} from "@/server/services/urbanizacion-planos";

const planTypeSchema = z.enum(["topografico", "morfologico", "curvas_nivel"]);

export async function GET() {
  try {
    const supabase = createSupabasePublicServerClient();
    const data = await queryUrbanizacionPlanos(supabase);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request) {
  try {
    const { supabase, user, role } = await requireLotPlanManager();
    let form;
    try {
      form = await request.formData();
    } catch {
      throw new AppError(400, "INVALID_FORM_DATA", "Envía el plano como formulario multipart.");
    }

    const parsedType = planTypeSchema.safeParse(form.get("tipo"));
    if (!parsedType.success) {
      throw new AppError(422, "INVALID_PLAN_TYPE", "Selecciona un tipo de plano válido.");
    }
    const file = form.get("archivo");
    if (!file || typeof file.arrayBuffer !== "function") {
      throw new AppError(400, "PLAN_FILE_REQUIRED", "Selecciona el archivo del plano.");
    }

    const data = await saveUrbanizacionPlano(supabase, { ...user, role }, parsedType.data, file);
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
