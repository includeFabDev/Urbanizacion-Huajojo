import "server-only";
import { AppError } from "@/server/errors";

export async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "El cuerpo de la solicitud debe ser JSON válido.");
  }
}

export function queryValidationError(issues) {
  return validationError(issues, "Revisa los filtros enviados.");
}

export function validationError(issues, message = "Revisa los datos enviados.") {
  return new AppError(
    400,
    "VALIDATION_ERROR",
    message,
    issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  );
}
