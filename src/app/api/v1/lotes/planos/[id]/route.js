import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLotPlanManager } from "@/server/auth/authorization";
import { apiErrorResponse, AppError } from "@/server/errors";
import { queryLotePlano } from "@/server/services/lotes";

const idSchema = z.string().uuid();

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    if (!idSchema.safeParse(id).success) {
      throw new AppError(400, "INVALID_ID", "El identificador del lote no es válido.");
    }

    const { supabase } = await requireLotPlanManager();
    const data = await queryLotePlano(supabase, id);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
