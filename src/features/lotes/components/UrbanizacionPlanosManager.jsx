"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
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
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 shadow-sm" aria-labelledby="urbanization-plans-title">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">UH-5 / UH-6</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900" id="urbanization-plans-title">
          Planos generales de la Urbanización
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Registra o reemplaza las láminas oficiales. Los cambios se publican en el catálogo.
        </p>
      </div>

      {errorMessage ? <p className="form-alert" role="alert">{errorMessage}</p> : null}
      {statusMessage ? <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{statusMessage}</p> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        {URBANIZATION_PLAN_TYPES.map((definition) => {
          const plan = plans.find((item) => item.tipo === definition.tipo) ?? definition;
          const file = files[definition.tipo];
          return (
            <article className="space-y-3 rounded-xl border border-border-subtle bg-white p-4" key={definition.tipo}>
              <div>
                <h2 className="font-semibold text-slate-900">{definition.titulo}</h2>
                <p className="text-sm text-slate-600">{definition.lamina}</p>
              </div>
              <PlanPreview plan={plan} />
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
  );
}

function PlanPreview({ plan }) {
  if (isPdf(plan.public_url)) {
    return (
      <iframe
        className="h-52 w-full rounded-lg border border-slate-200 bg-slate-50"
        src={`${plan.public_url}#toolbar=0&navpanes=0&view=FitH`}
        title={`${plan.titulo} · ${plan.lamina}`}
      />
    );
  }
  return (
    <Image
      alt={`${plan.titulo} · ${plan.lamina}`}
      className="h-52 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
      height={700}
      src={plan.public_url}
      unoptimized
      width={900}
    />
  );
}
