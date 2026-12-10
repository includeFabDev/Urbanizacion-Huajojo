import "server-only";
import { AppError, mapSupabaseError } from "@/server/errors";
import {
  createPublicStorageUrl,
  sanitizeLoteImageFileName,
} from "@/features/lotes/images";
import {
  resolveUrbanizacionPlanos,
  URBANIZATION_PLAN_BUCKET,
  URBANIZATION_PLAN_TYPES,
  validateUrbanizacionPlanFile,
} from "@/features/lotes/urbanization-plans";
import { hasAnyRole } from "@/server/auth/roles";
import {
  getPlanManagerUrbanizacionId,
  listUrbanizacionPlanos,
  getUrbanizacionPlano,
  upsertUrbanizacionPlano,
} from "@/server/repositories/urbanizacion-planos";

function throwOnDatabaseError(error) {
  if (!error) return;
  const mapped = mapSupabaseError(error);
  if (mapped) throw mapped;
  throw new AppError(503, "DATA_UNAVAILABLE", "No fue posible consultar los planos de la urbanización.");
}

export async function queryUrbanizacionPlanos(supabase) {
  const result = await listUrbanizacionPlanos(supabase);
  throwOnDatabaseError(result.error);
  return resolveUrbanizacionPlanos(result.data ?? []);
}

export async function saveUrbanizacionPlano(supabase, user, type, file) {
  if (!hasAnyRole(user?.role, ["owner", "topografo"])) {
    throw new AppError(403, "FORBIDDEN", "Esta función requiere el rol propietario o topógrafo.");
  }
  const planType = URBANIZATION_PLAN_TYPES.find((plan) => plan.tipo === type);
  if (!planType) {
    throw new AppError(422, "INVALID_PLAN_TYPE", "El tipo de plano no es válido.");
  }

  const validation = await validateUrbanizacionPlanFile(file);
  if (!validation.valid) {
    throw new AppError(422, "INVALID_URBANIZATION_PLAN", validation.message);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new AppError(503, "STORAGE_NOT_CONFIGURED", "El almacenamiento de planos no está configurado.");
  }

  const urbanization = await getPlanManagerUrbanizacionId(supabase);
  throwOnDatabaseError(urbanization.error);
  const previous = await getUrbanizacionPlano(supabase, urbanization.data, type);
  throwOnDatabaseError(previous.error);

  const fileName = sanitizeLoteImageFileName(file.name, validation.extension);
  const storagePath = `planos/${type}/${Date.now()}-${fileName}`;
  const storage = supabase.storage.from(URBANIZATION_PLAN_BUCKET);
  const upload = await storage.upload(storagePath, file, {
    contentType: file.type,
    upsert: false,
  });
  if (upload.error) {
    throw new AppError(503, "URBANIZATION_PLAN_UPLOAD_FAILED", "No se pudo cargar el plano de la urbanización.");
  }

  const saved = await upsertUrbanizacionPlano(supabase, {
    urbanizacion_id: urbanization.data,
    tipo: type,
    titulo: planType.titulo,
    lamina: planType.lamina,
    storage_path: storagePath,
    public_url: createPublicStorageUrl(supabaseUrl, URBANIZATION_PLAN_BUCKET, storagePath),
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  });

  if (saved.error) {
    const cleanup = await storage.remove([storagePath]);
    if (cleanup.error) {
      throw new AppError(
        503,
        "URBANIZATION_PLAN_CLEANUP_FAILED",
        "No se pudo guardar el plano ni limpiar el archivo temporal de Storage.",
      );
    }
    throwOnDatabaseError(saved.error);
  }

  if (previous.data?.storage_path && previous.data.storage_path !== storagePath) {
    const cleanup = await storage.remove([previous.data.storage_path]);
    if (cleanup.error) {
      throw new AppError(
        502,
        "PREVIOUS_URBANIZATION_PLAN_CLEANUP_FAILED",
        "El plano se actualizó, pero no se pudo eliminar el archivo anterior.",
      );
    }
  }

  return {
    ...saved.data,
    is_fallback: false,
  };
}
