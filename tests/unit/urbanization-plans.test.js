import { describe, expect, it } from "vitest";
import {
  createPublicStorageUrl,
  LOTE_PLAN_MAX_BYTES,
  URBANIZATION_PLAN_MAX_BYTES,
  validateLotePlanFile,
} from "../../src/features/lotes/images.js";
import {
  resolveUrbanizacionPlanos,
  URBANIZATION_PLAN_TYPES,
  validateUrbanizacionPlanFile,
} from "../../src/features/lotes/urbanization-plans.js";
import { hasAnyRole } from "../../src/server/auth/roles.js";

function makeFile(bytes, type, size = bytes.length) {
  const blob = new Blob([Uint8Array.from(bytes)], { type });
  return {
    name: "plano.pdf",
    size,
    type,
    slice: (...args) => blob.slice(...args),
  };
}

describe("planos de urbanización y de lotes", () => {
  it("valida imágenes y PDF para lote con el límite de 5 MB", async () => {
    await expect(validateLotePlanFile(makeFile(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      "image/png",
    ))).resolves.toEqual({ valid: true, extension: "png" });
    await expect(validateLotePlanFile(makeFile([0x25, 0x50, 0x44, 0x46, 0x2d], "application/pdf")))
      .resolves.toEqual({ valid: true, extension: "pdf" });
    await expect(validateLotePlanFile(makeFile(
      [0x25, 0x50, 0x44, 0x46, 0x2d],
      "application/pdf",
      LOTE_PLAN_MAX_BYTES + 1,
    ))).resolves.toMatchObject({ valid: false });
    await expect(validateLotePlanFile(makeFile([1, 2, 3], "application/pdf")))
      .resolves.toMatchObject({ valid: false });
  });

  it("valida PDF y WebP para planos generales con límite de 10 MB", async () => {
    await expect(validateUrbanizacionPlanFile(makeFile(
      [0x25, 0x50, 0x44, 0x46, 0x2d],
      "application/pdf",
      URBANIZATION_PLAN_MAX_BYTES,
    ))).resolves.toEqual({ valid: true, extension: "pdf" });
    await expect(validateUrbanizacionPlanFile(makeFile(
      [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50],
      "image/webp",
    ))).resolves.toEqual({ valid: true, extension: "webp" });
    await expect(validateUrbanizacionPlanFile(makeFile(
      [0x25, 0x50, 0x44, 0x46, 0x2d],
      "application/pdf",
      URBANIZATION_PLAN_MAX_BYTES + 1,
    ))).resolves.toMatchObject({ valid: false });
  });

  it("combina los planos publicados con las tres láminas base por defecto", () => {
    const fallbacks = resolveUrbanizacionPlanos();
    expect(fallbacks.map((plan) => plan.tipo))
      .toEqual(["topografico", "morfologico", "curvas_nivel"]);
    expect(fallbacks.every((plan) => plan.is_fallback)).toBe(true);
    expect(fallbacks.map((plan) => plan.public_url))
      .toEqual(URBANIZATION_PLAN_TYPES.map((plan) => plan.fallbackUrl));

    const active = resolveUrbanizacionPlanos([{
      tipo: "morfologico",
      titulo: "Plano Morfológico",
      lamina: "Lámina 2/3",
      storage_path: "planos/morfologico/123-plano.pdf",
      public_url: "https://example.supabase.co/public/plano.pdf",
    }]);
    expect(active[1]).toMatchObject({
      public_url: "https://example.supabase.co/public/plano.pdf",
      is_fallback: false,
    });
    expect(active[0].is_fallback).toBe(true);
    expect(active[2].is_fallback).toBe(true);
  });

  it("construye URL pública escapando segmentos y restringe los roles de gestión", () => {
    expect(createPublicStorageUrl(
      "https://example.supabase.co/",
      "lotes-imagenes",
      "planos/topografico/123-plano final.pdf",
    )).toBe(
      "https://example.supabase.co/storage/v1/object/public/lotes-imagenes/planos/topografico/123-plano%20final.pdf",
    );
    expect(hasAnyRole("owner", ["owner", "topografo"])).toBe(true);
    expect(hasAnyRole("topografo", ["owner", "topografo"])).toBe(true);
    expect(hasAnyRole("legal_advisor", ["owner", "topografo"])).toBe(false);
    expect(hasAnyRole(null, ["owner", "topografo"])).toBe(false);
  });
});
