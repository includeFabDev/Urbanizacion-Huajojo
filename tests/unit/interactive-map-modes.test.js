import { describe, expect, it } from "vitest";
import {
  getMapLayerBlendMode,
  getMapViewConfiguration,
  MAP_LAYER_RENDER_ORDER,
} from "../../src/features/lotes/map-view-modes.js";

describe("modos de visualización cartográfica", () => {
  it("muestra cada lámina como vista individual a opacidad completa", () => {
    expect(getMapViewConfiguration("topografico")).toMatchObject({
      activeType: "topografico",
      visibility: {
        topografico: true,
        morfologico: false,
        curvas_nivel: false,
        lotes: true,
      },
      opacity: { topografico: 1 },
    });
    expect(getMapViewConfiguration("morfologico")).toMatchObject({
      activeType: "morfologico",
      visibility: {
        topografico: false,
        morfologico: true,
        curvas_nivel: false,
        lotes: true,
      },
      opacity: { morfologico: 1 },
    });
    expect(getMapViewConfiguration("curvas_nivel")).toMatchObject({
      activeType: "curvas_nivel",
      visibility: {
        topografico: false,
        morfologico: false,
        curvas_nivel: true,
        lotes: true,
      },
      opacity: { curvas_nivel: 1 },
    });
  });

  it("activa el modo híbrido con satelital debajo de topografía y curvas", () => {
    const hybrid = getMapViewConfiguration("hibrida");
    expect(hybrid).toMatchObject({
      activeType: "morfologico",
      visibility: {
        morfologico: true,
        topografico: true,
        curvas_nivel: true,
        lotes: true,
      },
      opacity: { morfologico: 1, topografico: 1, curvas_nivel: 1 },
    });
    expect(MAP_LAYER_RENDER_ORDER).toEqual([
      "morfologico",
      "topografico",
      "curvas_nivel",
      "lotes",
    ]);
  });

  it("solo multiplica las capas técnicas sobre el fondo satelital", () => {
    expect(getMapLayerBlendMode("topografico", { morfologico: true })).toBe("multiply");
    expect(getMapLayerBlendMode("curvas_nivel", { morfologico: true })).toBe("multiply");
    expect(getMapLayerBlendMode("curvas_nivel", { morfologico: false })).toBe("normal");
    expect(getMapLayerBlendMode("topografico", { morfologico: false })).toBe("normal");
  });
});
