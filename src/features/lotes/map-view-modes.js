export const MAP_LAYER_RENDER_ORDER = Object.freeze([
  "morfologico",
  "topografico",
  "curvas_nivel",
  "lotes",
]);

export const MAP_VIEW_MODES = Object.freeze([
  { tipo: "topografico", label: "Topográfico · 3/3" },
  { tipo: "morfologico", label: "Morfológico · 2/3" },
  { tipo: "curvas_nivel", label: "Curvas de nivel · 1/3" },
  { tipo: "hibrida", label: "Vista híbrida" },
]);

export function getMapViewConfiguration(mode) {
  if (!MAP_VIEW_MODES.some((item) => item.tipo === mode)) {
    throw new Error(`Modo cartográfico no reconocido: ${mode}`);
  }

  const isHybrid = mode === "hibrida";
  return {
    mode,
    activeType: isHybrid ? "morfologico" : mode,
    visibility: {
      topografico: isHybrid || mode === "topografico",
      morfologico: isHybrid || mode === "morfologico",
      curvas_nivel: isHybrid || mode === "curvas_nivel",
      lotes: true,
    },
    opacity: {
      topografico: 1,
      morfologico: 1,
      curvas_nivel: 1,
    },
  };
}

export function getMapLayerBlendMode(layer, visibility) {
  if (!MAP_LAYER_RENDER_ORDER.includes(layer)) {
    throw new Error(`Nivel cartográfico no reconocido: ${layer}`);
  }
  if ((layer === "topografico" || layer === "curvas_nivel") && visibility.morfologico) {
    return "multiply";
  }
  return "normal";
}
