export const LOTE_IMAGE_BUCKET = "lotes-imagenes";
export const LOTE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const LOTE_PLAN_MAX_BYTES = 5 * 1024 * 1024;
export const URBANIZATION_PLAN_MAX_BYTES = 10 * 1024 * 1024;

const fileTypes = {
  "image/jpeg": {
    extension: "jpg",
    matches(bytes) {
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    },
  },
  "image/png": {
    extension: "png",
    matches(bytes) {
      return bytes.length >= 8
        && bytes[0] === 0x89
        && bytes[1] === 0x50
        && bytes[2] === 0x4e
        && bytes[3] === 0x47
        && bytes[4] === 0x0d
        && bytes[5] === 0x0a
        && bytes[6] === 0x1a
        && bytes[7] === 0x0a;
    },
  },
  "image/webp": {
    extension: "webp",
    matches(bytes) {
      return bytes.length >= 12
        && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
        && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    },
  },
  "application/pdf": {
    extension: "pdf",
    matches(bytes) {
      return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
    },
  },
};

export async function validatePlanFile(file, maxBytes, { allowPdf = false } = {}) {
  if (!file || typeof file.slice !== "function" || !Number.isFinite(file.size)) {
    return { valid: false, message: "Selecciona un archivo válido." };
  }
  if (file.size === 0) {
    return { valid: false, message: "El archivo está vacío." };
  }
  if (file.size > maxBytes) {
    return { valid: false, message: `El archivo no debe superar ${Math.floor(maxBytes / (1024 * 1024))} MB.` };
  }

  const type = fileTypes[file.type];
  if (!type || (!allowPdf && file.type === "application/pdf")) {
    return {
      valid: false,
      message: allowPdf
        ? "Solo se permiten archivos JPEG, PNG, WebP o PDF."
        : "Solo se permiten imágenes JPEG, PNG o WebP.",
    };
  }

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!type.matches(bytes)) {
    return { valid: false, message: "El contenido del archivo no coincide con su formato declarado." };
  }
  return { valid: true, extension: type.extension };
}

export function validateLoteImageFile(file) {
  return validatePlanFile(file, LOTE_IMAGE_MAX_BYTES);
}

export function validateLotePlanFile(file) {
  return validatePlanFile(file, LOTE_PLAN_MAX_BYTES, { allowPdf: true });
}

export function sanitizeLoteImageFileName(fileName, extension) {
  const baseName = String(fileName || "imagen")
    .replace(/\.[^.]+$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${baseName || "imagen"}.${extension}`;
}

export function createPublicLoteImageUrl(supabaseUrl, imagePath) {
  if (!supabaseUrl || !imagePath) return null;
  return createPublicStorageUrl(supabaseUrl, LOTE_IMAGE_BUCKET, imagePath);
}

export function createPublicStorageUrl(supabaseUrl, bucket, storagePath) {
  if (!supabaseUrl || !bucket || !storagePath) return null;
  const encodedPath = storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${bucket}/${encodedPath}`;
}
