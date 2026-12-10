import "server-only";
import { AppError, mapSupabaseError } from "@/server/errors";
import {
  createLote,
  getAdminLote,
  getPublicLote,
  listAdminLotes,
  listManzanos,
  listPublicManzanos,
  listPublicLotes,
  listLotePlanos,
  getLotePlano,
  updateLote,
  setLoteImage,
} from "@/server/repositories/lotes";
import {
  createPublicLoteImageUrl,
  LOTE_IMAGE_BUCKET,
  sanitizeLoteImageFileName,
  validateLotePlanFile,
} from "@/features/lotes/images";

function throwOnDatabaseError(error) {
  if (!error) return;
  const mapped = mapSupabaseError(error);
  if (mapped) throw mapped;
  throw new AppError(503, "DATA_UNAVAILABLE", "No fue posible consultar los lotes.");
}

export async function queryAdminLotes(supabase, query) {
  const result = await listAdminLotes(supabase, query);
  throwOnDatabaseError(result.error);
  return result;
}

export async function queryAdminLote(supabase, id) {
  const result = await getAdminLote(supabase, id);
  throwOnDatabaseError(result.error);
  if (!result.data) throw new AppError(404, "NOT_FOUND", "No se encontró el lote solicitado.");
  return result.data;
}

export async function registerLote(supabase, input) {
  const result = await createLote(supabase, input);
  throwOnDatabaseError(result.error);
  return queryAdminLote(supabase, result.data);
}

export async function editLote(supabase, id, version, fields) {
  const result = await updateLote(supabase, id, version, fields);
  throwOnDatabaseError(result.error);
  return queryAdminLote(supabase, id);
}

export async function replaceLoteImage(supabase, id, file) {
  const validation = await validateLotePlanFile(file);
  if (!validation.valid) {
    throw new AppError(422, "INVALID_LOTE_IMAGE", validation.message);
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new AppError(503, "STORAGE_NOT_CONFIGURED", "El almacenamiento de imágenes no está configurado.");
  }

  const fileName = sanitizeLoteImageFileName(file.name, validation.extension);
  const imagePath = `lotes/${id}/${Date.now()}-${fileName}`;
  const storage = supabase.storage.from(LOTE_IMAGE_BUCKET);
  const upload = await storage.upload(imagePath, file, {
    contentType: file.type,
    upsert: false,
  });
  if (upload.error) {
    throw new AppError(503, "LOTE_IMAGE_UPLOAD_FAILED", "No se pudo cargar la imagen del lote.");
  }

  const update = await setLoteImage(supabase, id, imagePath);
  if (update.error) {
    const cleanup = await storage.remove([imagePath]);
    if (cleanup.error) {
      throw new AppError(
        503,
        "LOTE_IMAGE_CLEANUP_FAILED",
        "No se pudo guardar la imagen ni limpiar el archivo temporal de Storage.",
      );
    }
    throwOnDatabaseError(update.error);
  }

  if (update.data && update.data !== imagePath) {
    const cleanup = await storage.remove([update.data]);
    if (cleanup.error) {
      throw new AppError(
        502,
        "PREVIOUS_LOTE_IMAGE_CLEANUP_FAILED",
        "La imagen se actualizó, pero no se pudo eliminar la imagen anterior.",
      );
    }
  }

  return {
    imagen_path: imagePath,
    public_url: createPublicLoteImageUrl(supabaseUrl, imagePath),
  };
}

export async function deleteLoteImage(supabase, id) {
  const update = await setLoteImage(supabase, id, null);
  throwOnDatabaseError(update.error);
  if (update.data) {
    const removal = await supabase.storage.from(LOTE_IMAGE_BUCKET).remove([update.data]);
    if (removal.error) {
      throw new AppError(
        502,
        "LOTE_IMAGE_DELETE_FAILED",
        "La imagen se desvinculó del lote, pero no se pudo eliminar el archivo de Storage.",
      );
    }
  }
  return { imagen_path: null, public_url: null };
}

export async function queryManzanos(supabase) {
  const result = await listManzanos(supabase);
  throwOnDatabaseError(result.error);
  return result.data ?? [];
}

export async function queryPublicManzanos(supabase) {
  const result = await listPublicManzanos(supabase);
  throwOnDatabaseError(result.error);
  return result.data ?? [];
}

export async function queryPublicLotes(supabase, query) {
  const result = await listPublicLotes(supabase, query);
  throwOnDatabaseError(result.error);
  return result;
}

export async function queryPublicLote(supabase, id) {
  const result = await getPublicLote(supabase, id);
  throwOnDatabaseError(result.error);
  if (!result.data) throw new AppError(404, "NOT_FOUND", "No se encontró un lote disponible.");
  return result.data;
}

export async function queryLotePlanos(supabase) {
  const result = await listLotePlanos(supabase);
  throwOnDatabaseError(result.error);
  return result.data ?? [];
}

export async function queryLotePlano(supabase, id) {
  const result = await getLotePlano(supabase, id);
  throwOnDatabaseError(result.error);
  if (!result.data) throw new AppError(404, "NOT_FOUND", "No se encontró el lote solicitado.");
  return result.data;
}
