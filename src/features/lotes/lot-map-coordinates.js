export const LOT_MAP_FRAME = Object.freeze({
  width: 3920,
  height: 3640,
  west: 299585,
  east: 299865,
  south: 8358590,
  north: 8358850,
});

export const LOT_MAP_CALIBRATIONS_KEY = "huajojo:lot-map-calibrations:v1";
const CALIBRATION_CHANGE_EVENT = "huajojo:lot-map-calibration-change";
const STORAGE_ERROR_PREFIX = "!huajojo-storage-error:";
export const LOT_MAP_ANCHOR_COUNTS = Object.freeze({
  "M-A": 10,
  "M-B": 22,
  "M-C": 10,
  "M-D": 19,
});

const REFERENCE_ANCHORS = {
  "M-A": [
    [8.86, 31.49], [8.35, 37.45], [8.95, 42.95], [8.41, 48.29],
    [8.77, 53.67], [8.74, 58.97], [8.68, 64.31], [8.65, 69.00],
    [8.62, 72.91], [8.59, 76.75],
  ],
  "M-B": [
    [19.45, 35.17], [23.92, 36.02], [28.43, 36.64], [32.90, 37.25],
    [21.65, 43.44], [30.57, 44.32], [21.62, 48.26], [30.54, 49.14],
    [21.59, 53.05], [30.50, 53.93], [21.55, 57.87], [30.50, 58.74],
    [21.55, 62.65], [30.47, 63.56], [21.52, 67.67], [30.44, 68.55],
    [21.49, 72.94], [30.41, 73.85], [26.12, 57.32], [18.84, 79.19],
    [22.26, 79.35], [25.86, 79.84],
  ],
  "M-C": [
    [48.20, 39.83], [53.19, 40.74], [58.24, 41.62], [63.30, 42.33],
    [68.53, 43.86], [50.75, 47.93], [50.87, 53.37], [58.43, 51.97],
    [63.42, 52.82], [68.33, 53.50],
  ],
  "M-D": [
    [50.14, 63.82], [50.11, 69.59], [50.08, 75.35], [49.41, 81.57],
    [57.31, 79.71], [56.61, 67.63], [62.66, 80.53], [60.75, 68.45],
    [67.95, 81.18], [65.22, 69.29], [72.84, 81.86], [69.60, 70.11],
    [77.46, 82.77], [74.05, 70.56], [81.88, 83.56], [78.46, 71.05],
    [86.54, 83.49], [82.88, 71.77], [67.07, 75.98],
  ],
};

const CALIBRATION_REQUIRED = new Set(["M-A:8", "M-A:9", "M-A:10", "M-B:19", "M-D:19"]);

export function getLotMapAnchor(manzanoCodigo, loteNumero) {
  const code = String(manzanoCodigo ?? "").trim().toUpperCase();
  const number = Number(loteNumero);
  const point = REFERENCE_ANCHORS[code]?.[number - 1];

  if (!Number.isInteger(number) || !point) return null;

  const key = `${code}:${number}`;
  return {
    manzanoCodigo: code,
    loteNumero: number,
    x: point[0],
    y: point[1],
    w: 2.1,
    h: 2.1,
    isReferenceOnly: true,
    needsCalibration: CALIBRATION_REQUIRED.has(key),
    calibrationKey: key,
  };
}

export function getAllLotMapAnchors(lotes = []) {
  return lotes.flatMap((lot) => {
    const code = lot.manzano_codigo ?? lot.manzano?.codigo ?? lot.manzanoCodigo;
    const anchor = getLotMapAnchor(code, lot.numero ?? lot.lote_numero);
    return anchor ? [{ ...lot, ...anchor }] : [];
  });
}

export function clampMapZoom(zoom) {
  return Math.min(3.5, Math.max(1, Number(zoom) || 1));
}

function clampMapOffset(offset, width, height, zoom) {
  return {
    x: Math.min(0, Math.max(width * (1 - zoom), offset.x)),
    y: Math.min(0, Math.max(height * (1 - zoom), offset.y)),
  };
}

export function getMapFocusOffset(anchor, width, height, zoom = 2.5) {
  const scale = clampMapZoom(zoom);
  if (!anchor || width <= 0 || height <= 0) return { x: 0, y: 0 };

  return clampMapOffset({
    x: width / 2 - (anchor.x / 100) * width * scale,
    y: height / 2 - (anchor.y / 100) * height * scale,
  }, width, height, scale);
}

export function getZoomedMapOffset(offset, currentZoom, nextZoom, pointerX, pointerY, width, height) {
  const previousScale = clampMapZoom(currentZoom);
  const nextScale = clampMapZoom(nextZoom);
  if (width <= 0 || height <= 0) return { x: 0, y: 0 };

  return clampMapOffset({
    x: pointerX - ((pointerX - offset.x) / previousScale) * nextScale,
    y: pointerY - ((pointerY - offset.y) / previousScale) * nextScale,
  }, width, height, nextScale);
}

function resolveStorage(storage) {
  if (storage) return storage;
  return typeof window === "undefined" ? null : window.localStorage;
}

export function readLotMapCalibrations(storage) {
  const target = resolveStorage(storage);
  if (!target) return {};
  return parseLotMapCalibrations(target.getItem(LOT_MAP_CALIBRATIONS_KEY));
}

export function parseLotMapCalibrations(raw) {
  if (!raw) return {};
  if (raw.startsWith(STORAGE_ERROR_PREFIX)) {
    throw new Error(raw.slice(STORAGE_ERROR_PREFIX.length));
  }

  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("El archivo local de calibraciones tiene una estructura inválida.");
  }

  for (const [key, point] of Object.entries(parsed)) {
    if (!/^M-[A-D]:\d+$/.test(key) || !point || typeof point !== "object") {
      throw new Error("El archivo local de calibraciones contiene una entrada inválida.");
    }
    if (
      !Number.isFinite(point.x) || !Number.isFinite(point.y)
      || point.x < 0 || point.x > 100 || point.y < 0 || point.y > 100
    ) {
      throw new Error(`La calibración local ${key} debe usar coordenadas entre 0 y 100.`);
    }
  }

  return parsed;
}

export function saveLotMapCalibration(manzanoCodigo, loteNumero, point, storage) {
  const anchor = getLotMapAnchor(manzanoCodigo, loteNumero);
  if (!anchor || !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) {
    throw new Error("No se puede guardar una calibración para este lote.");
  }
  if (point.x < 0 || point.x > 100 || point.y < 0 || point.y > 100) {
    throw new Error("Las coordenadas de calibración deben estar entre 0 y 100.");
  }

  const target = resolveStorage(storage);
  if (!target) throw new Error("El almacenamiento local no está disponible en este entorno.");
  const calibrations = readLotMapCalibrations(target);
  calibrations[anchor.calibrationKey] = { x: point.x, y: point.y };
  target.setItem(LOT_MAP_CALIBRATIONS_KEY, JSON.stringify(calibrations));
  if (typeof window !== "undefined" && target === window.localStorage) {
    window.dispatchEvent(new Event(CALIBRATION_CHANGE_EVENT));
  }
  return calibrations;
}

export function applyLotMapCalibrations(anchors, calibrations = {}) {
  return anchors.map((anchor) => {
    const point = calibrations[anchor.calibrationKey];
    return point
      ? { ...anchor, x: point.x, y: point.y, calibratedLocally: true }
      : anchor;
  });
}

export function subscribeToLotMapCalibrations(listener) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", listener);
  window.addEventListener(CALIBRATION_CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CALIBRATION_CHANGE_EVENT, listener);
  };
}

export function getLotMapCalibrationsSnapshot() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(LOT_MAP_CALIBRATIONS_KEY) ?? "";
  } catch (error) {
    return `${STORAGE_ERROR_PREFIX}${error.message}`;
  }
}

export function getLotMapCalibrationsServerSnapshot() {
  return "";
}
