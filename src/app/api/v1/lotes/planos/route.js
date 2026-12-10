import { NextResponse } from "next/server";
import { requireLotPlanManager } from "@/server/auth/authorization";
import { apiErrorResponse } from "@/server/errors";
import { queryLotePlanos } from "@/server/services/lotes";

export async function GET() {
  try {
    const { supabase } = await requireLotPlanManager();
    const data = await queryLotePlanos(supabase);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
