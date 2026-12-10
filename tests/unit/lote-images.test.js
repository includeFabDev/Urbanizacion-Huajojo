import { describe, expect, it } from "vitest";
import {
  createPublicLoteImageUrl,
  LOTE_IMAGE_MAX_BYTES,
  sanitizeLoteImageFileName,
  validateLoteImageFile,
} from "../../src/features/lotes/images.js";

function makeFile(bytes, type, name = "croquis final.png") {
  const blob = new Blob([Uint8Array.from(bytes)], { type });
  return {
    name,
    size: blob.size,
    type,
    slice: (...args) => blob.slice(...args),
  };
}

describe("imágenes de lotes", () => {
  it.each([
    ["image/jpeg", [0xff, 0xd8, 0xff, 0x00], "jpg"],
    ["image/png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "png"],
    ["image/webp", [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], "webp"],
  ])("acepta el formato real %s", async (type, bytes, extension) => {
    await expect(validateLoteImageFile(makeFile(bytes, type)))
      .resolves.toEqual({ valid: true, extension });
  });

  it("rechaza formato no admitido, contenido que no coincide y archivos mayores de 5 MB", async () => {
    await expect(validateLoteImageFile(makeFile([1, 2, 3], "image/gif")))
      .resolves.toMatchObject({ valid: false });
    await expect(validateLoteImageFile(makeFile([1, 2, 3], "image/png")))
      .resolves.toMatchObject({ valid: false });
    await expect(validateLoteImageFile({
      ...makeFile([0x89, 0x50, 0x4e, 0x47], "image/png"),
      size: LOTE_IMAGE_MAX_BYTES + 1,
    })).resolves.toMatchObject({ valid: false });
  });

  it("sanitiza nombres y construye una URL pública con segmentos escapados", () => {
    expect(sanitizeLoteImageFileName("Croquis Ñandú final.PNG", "png"))
      .toBe("croquis-nandu-final.png");
    expect(createPublicLoteImageUrl(
      "https://example.supabase.co/",
      "lotes/abc/123-croquis final.png",
    )).toBe(
      "https://example.supabase.co/storage/v1/object/public/lotes-imagenes/lotes/abc/123-croquis%20final.png",
    );
    expect(createPublicLoteImageUrl("https://example.supabase.co", null)).toBeNull();
  });
});
