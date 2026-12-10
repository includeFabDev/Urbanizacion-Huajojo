import { describe, expect, it } from "vitest";
import {
  applyLotMapCalibrations,
  clampMapZoom,
  getAllLotMapAnchors,
  getLotMapAnchor,
  getMapFocusOffset,
  getZoomedMapOffset,
  LOT_MAP_ANCHOR_COUNTS,
  LOT_MAP_CALIBRATIONS_KEY,
  LOT_MAP_FRAME,
  readLotMapCalibrations,
  saveLotMapCalibration,
} from "../../src/features/lotes/lot-map-coordinates.js";

describe("coordenadas referenciales del plano de lotes", () => {
  it("mapea 61 registros con coordenadas y manzano válidos", () => {
    const lots = Object.entries(LOT_MAP_ANCHOR_COUNTS).flatMap(([manzano_codigo, count]) =>
      Array.from({ length: count }, (_, index) => ({
        manzano_codigo,
        numero: index + 1,
        id: `${manzano_codigo}-${index + 1}`,
      })),
    );
    const anchors = getAllLotMapAnchors(lots);
    const counts = anchors.reduce((result, anchor) => {
      result[anchor.manzanoCodigo] = (result[anchor.manzanoCodigo] ?? 0) + 1;
      return result;
    }, {});

    expect(anchors).toHaveLength(61);
    for (const [code, count] of Object.entries(LOT_MAP_ANCHOR_COUNTS)) {
      expect(counts[code]).toBe(count);
    }
    expect(anchors.every(({ x, y, w, h }) =>
      x >= 0 && x <= 100 && y >= 0 && y <= 100 && w > 0 && h > 0,
    )).toBe(true);
    expect(getLotMapAnchor("M-D", 19)).toMatchObject({
      needsCalibration: true,
      isReferenceOnly: true,
    });
  });

  it("rechaza manzanos y números sin ancla", () => {
    expect(getLotMapAnchor("M-E", 1)).toBeNull();
    expect(getLotMapAnchor("M-A", 11)).toBeNull();
    expect(getLotMapAnchor("M-A", "1x")).toBeNull();
  });

  it("centra el lote seleccionado y limita el zoom y el desplazamiento", () => {
    const center = getMapFocusOffset({ x: 50, y: 50 }, 800, 600);
    expect(center).toEqual({ x: -600, y: -450 });
    expect(getMapFocusOffset({ x: 0, y: 0 }, 800, 600, 4))
      .toEqual({ x: 0, y: 0 });
    expect(clampMapZoom(4)).toBe(3.5);
    expect(clampMapZoom(0.5)).toBe(1);
    expect(getZoomedMapOffset({ x: 0, y: 0 }, 1, 2, 400, 300, 800, 600))
      .toEqual({ x: -400, y: -300 });
    expect(LOT_MAP_FRAME).toMatchObject({ width: 3920, height: 3640 });
  });

  it("persiste y aplica calibraciones locales sin alterar el ancla base", () => {
    const values = new Map();
    const storage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    };
    const saved = saveLotMapCalibration("M-A", 1, { x: 12, y: 34 }, storage);
    const base = getLotMapAnchor("M-A", 1);
    const adjusted = applyLotMapCalibrations([{ ...base }], saved)[0];

    expect(values.has(LOT_MAP_CALIBRATIONS_KEY)).toBe(true);
    expect(readLotMapCalibrations(storage)).toEqual({ "M-A:1": { x: 12, y: 34 } });
    expect(adjusted).toMatchObject({ x: 12, y: 34, calibratedLocally: true });
    expect(base).toMatchObject({ x: 8.86, y: 31.49 });
  });
});
