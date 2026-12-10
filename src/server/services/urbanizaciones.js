import "server-only";
import { AppError, mapSupabaseError } from "@/server/errors";
import { updateActiveUrbanizationLegalData } from "@/server/repositories/urbanizaciones";

export async function saveActiveUrbanizationLegalData(supabase, fields) {
  const result = await updateActiveUrbanizationLegalData(supabase, fields);
  if (result.error) {
    const mapped = mapSupabaseError(result.error);
    if (mapped) throw mapped;
    throw new AppError(503, "DATA_UNAVAILABLE", "No fue posible guardar los datos legales de la urbanización.");
  }
  if (result.ambiguous) {
    throw new AppError(
      409,
      "URBANIZATION_AMBIGUOUS",
      "No se puede determinar una única urbanización activa para actualizar.",
    );
  }
  if (result.notFound || !result.data) {
    throw new AppError(404, "URBANIZATION_NOT_FOUND", "No se encontró la urbanización activa.");
  }
  return result.data;
}
