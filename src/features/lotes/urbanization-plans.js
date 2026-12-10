import { URBANIZATION_PLAN_MAX_BYTES, validatePlanFile } from "./images";

export const URBANIZATION_PLAN_BUCKET = "lotes-imagenes";

export const URBANIZATION_PLAN_TYPES = [
  {
    tipo: "topografico",
    titulo: "Plano Topográfico (Manzanos y Medidas)",
    lamina: "Lámina 3/3",
    fallbackUrl: "/planos/plano-topografico.pdf",
    downloadName: "3_PLANO_TOPOGRAFICO_HUAJOJO_2025.pdf",
  },
  {
    tipo: "morfologico",
    titulo: "Plano Morfológico (Vista Satelital)",
    lamina: "Lámina 2/3",
    fallbackUrl: "/planos/plano-morfologico.pdf",
    downloadName: "2_PLANO_MORFOLOGICO_HUAJOJO_2025.pdf",
  },
  {
    tipo: "curvas_nivel",
    titulo: "Plano de Curvas de Nivel",
    lamina: "Lámina 1/3",
    fallbackUrl: "/planos/plano-curvas-nivel.pdf",
    downloadName: "1_PLANO_CURVAS_DE_NIVEL_HUAJOJO_2025.pdf",
  },
];

export function resolveUrbanizacionPlanos(records = []) {
  const plansByType = new Map(
    records
      .filter((record) => URBANIZATION_PLAN_TYPES.some((plan) => plan.tipo === record.tipo))
      .map((record) => [record.tipo, record]),
  );

  return URBANIZATION_PLAN_TYPES.map((plan) => {
    const active = plansByType.get(plan.tipo);
    if (!active) {
      return {
        ...plan,
        public_url: plan.fallbackUrl,
        storage_path: null,
        is_fallback: true,
      };
    }

    return {
      ...plan,
      titulo: active.titulo || plan.titulo,
      lamina: active.lamina || plan.lamina,
      public_url: active.public_url,
      storage_path: active.storage_path,
      updated_at: active.updated_at,
      is_fallback: false,
    };
  });
}

export function validateUrbanizacionPlanFile(file) {
  return validatePlanFile(file, URBANIZATION_PLAN_MAX_BYTES, { allowPdf: true });
}
