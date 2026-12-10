"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import ImageZoomModal from "@/features/lotes/components/ImageZoomModal";
import {
  resolveUrbanizacionPlanos,
  URBANIZATION_PLAN_TYPES,
  validateUrbanizacionPlanFile,
} from "@/features/lotes/urbanization-plans";

function isPdf(url) {
  return String(url).split(/[?#]/, 1)[0].toLowerCase().endsWith(".pdf");
}

export default function UrbanizacionPlanosManager() {
  const [plans, setPlans] = useState(() => resolveUrbanizacionPlanos());
  const [files, setFiles] = useState({});
  const [busyType, setBusyType] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [previewPlan, setPreviewPlan] = useState(null);

  const refresh = useCallback(async () => {
    const result = await apiRequest("/api/v1/urbanizacion/planos");
    setPlans(result.data);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/api/v1/urbanizacion/planos")
      .then((result) => {
        if (active) setPlans(result.data);
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function upload(type) {
    const file = files[type];
    const validation = await validateUrbanizacionPlanFile(file);
    if (!validation.valid) {
      setErrorMessage(validation.message);
      setStatusMessage("");
      return;
    }

    setBusyType(type);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const body = new FormData();
      body.append("tipo", type);
      body.append("archivo", file);
      await apiRequest("/api/v1/urbanizacion/planos", { method: "POST", body });
      await refresh();
      setFiles((current) => ({ ...current, [type]: null }));
      setStatusMessage("El plano de la urbanización se guardó correctamente.");
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBusyType("");
    }
  }

  return (
    <details className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 hover:bg-emerald-50/50 sm:px-5">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
            <svg className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
              <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15" />
            </svg>
          </span>
          <span>
            <span className="block text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">UH-5 / UH-6</span>
            <span className="mt-0.5 block text-base font-bold text-slate-950" id="urbanization-plans-title">Planos generales de la Urbanización</span>
          </span>
        </span>
        <span className="flex items-center gap-3">
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900">
            {plans.length} láminas vigentes · Ver / Actualizar láminas
          </span>
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg border border-slate-200 text-emerald-800">⌄</span>
        </span>
      </summary>
      <section aria-labelledby="urbanization-plans-title" className="space-y-4 border-t border-slate-100 p-4 sm:p-5">
        <p className="text-sm text-slate-600">
          Registra o reemplaza las láminas oficiales. Los cambios se publican en el catálogo.
        </p>
        {errorMessage ? <p className="form-alert" role="alert">{errorMessage}</p> : null}
        {statusMessage ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{statusMessage}</p> : null}

        <div className="grid gap-4 lg:grid-cols-3">
          {URBANIZATION_PLAN_TYPES.map((definition) => {
            const plan = plans.find((item) => item.tipo === definition.tipo) ?? definition;
            const file = files[definition.tipo];
            return (
              <article className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4" key={definition.tipo}>
                <div>
                  <h2 className="font-semibold text-slate-950">{definition.titulo}</h2>
                  <p className="text-sm text-slate-600">{definition.lamina}</p>
                </div>
                <PlanPreview onZoom={setPreviewPlan} plan={plan} />
                <p className="text-xs text-slate-500">
                  {plan.is_fallback ? "Versión oficial base de agosto de 2025" : "Versión vigente en Storage"}
                </p>
                <label className="form-label">
                  {plan.is_fallback ? "Seleccionar archivo para registrar" : "Seleccionar archivo para reemplazar"}
                  <input
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    className="form-control"
                    disabled={Boolean(busyType)}
                    onChange={(event) => {
                      setFiles((current) => ({ ...current, [definition.tipo]: event.target.files?.[0] ?? null }));
                      setErrorMessage("");
                      setStatusMessage("");
                    }}
                    type="file"
                  />
                </label>
                <p className="field-help">PDF, JPG, PNG o WebP; máximo 10 MB.</p>
                <button
                  className="btn-primary"
                  disabled={!file || Boolean(busyType)}
                  onClick={() => upload(definition.tipo)}
                  type="button"
                >
                  {busyType === definition.tipo ? "Guardando…" : plan.is_fallback ? "Registrar lámina" : "Actualizar lámina"}
                </button>
              </article>
            );
          })}
        </div>
      </section>
      <ImageZoomModal
        imageUrl={previewPlan && !isPdf(previewPlan.public_url) ? previewPlan.public_url : ""}
        onClose={() => setPreviewPlan(null)}
        open={Boolean(previewPlan && !isPdf(previewPlan.public_url))}
        title={previewPlan ? `${previewPlan.titulo} · ${previewPlan.lamina}` : ""}
      />
    </details>
  );
}

function PlanPreview({ onZoom, plan }) {
  if (isPdf(plan.public_url)) {
    return (
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <iframe
          className="h-52 w-full bg-slate-50"
          src={`${plan.public_url}#toolbar=0&navpanes=0&view=FitH`}
          title={`${plan.titulo} · ${plan.lamina}`}
        />
        <a className="block border-t border-slate-100 px-3 py-2 text-xs font-semibold text-emerald-800 underline" href={plan.public_url} rel="noreferrer" target="_blank">
          Abrir PDF en pantalla completa ↗
        </a>
      </div>
    );
  }
  return (
    <button
      aria-label={`Ampliar ${plan.titulo}`}
      className="group relative block h-52 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900"
      onClick={() => onZoom(plan)}
      type="button"
    >
      <Image
        alt={`${plan.titulo} · ${plan.lamina}`}
        className="h-full w-full object-contain"
        height={700}
        src={plan.public_url}
        unoptimized
        width={900}
      />
      <span className="absolute inset-x-0 bottom-0 bg-slate-950/70 px-3 py-2 text-left text-xs font-semibold text-white">
        Ampliar lámina
      </span>
    </button>
  );
}
