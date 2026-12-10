"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import { resolveUrbanizacionPlanos } from "@/features/lotes/urbanization-plans";
import ImageZoomModal from "@/features/lotes/components/ImageZoomModal";

function isPdf(url) {
  return String(url).split(/[?#]/, 1)[0].toLowerCase().endsWith(".pdf");
}

export default function UrbanizacionPlanosViewer() {
  const [plans, setPlans] = useState(() => resolveUrbanizacionPlanos());
  const [activeType, setActiveType] = useState("topografico");
  const [expanded, setExpanded] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const activePlan = plans.find((plan) => plan.tipo === activeType) ?? plans[0];
  const activePlanIsPdf = isPdf(activePlan.public_url);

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

  return (
    <section
      aria-label="Planos oficiales de la Urbanización Huajojó"
      className={expanded
        ? "fixed inset-2 z-50 flex flex-col rounded-xl border border-border-subtle bg-white p-3 shadow-2xl sm:inset-6 sm:p-5"
        : "rounded-xl border border-border-subtle bg-white p-4 shadow-sm sm:p-5"}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Planos oficiales y distribución de manzanos</h2>
          <p className="mt-1 text-sm text-slate-600">Láminas oficiales de agosto de 2025. El plano topográfico se muestra primero.</p>
        </div>
        <div className="flex gap-2">
          <a className="btn-secondary text-sm" download={activePlan.downloadName} href={activePlan.public_url}>
            Descargar plano
          </a>
          {activePlanIsPdf ? (
            <a
              className="btn-secondary text-sm"
              href={activePlan.public_url}
              rel="noreferrer"
              target="_blank"
            >
              Abrir en pantalla completa
            </a>
          ) : null}
          <button
            aria-pressed={expanded}
            className="btn-secondary text-sm"
            onClick={() => setExpanded((current) => !current)}
            type="button"
          >
            {expanded ? "Cerrar vista completa" : "Ampliar visor"}
          </button>
        </div>
      </div>

      {errorMessage ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
          No se pudo consultar la versión actualizada; se muestran las láminas oficiales base. {errorMessage}
        </p>
      ) : null}
      <div aria-label="Seleccionar plano" className="mt-4 flex flex-wrap gap-2" role="tablist">
        {plans.map((plan) => (
          <button
            aria-selected={activeType === plan.tipo}
            className={activeType === plan.tipo
              ? "rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white"
              : "rounded-lg border border-border-subtle bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"}
            id={`plan-tab-${plan.tipo}`}
            key={plan.tipo}
            onClick={() => setActiveType(plan.tipo)}
            role="tab"
            type="button"
          >
            {plan.tipo === "topografico"
              ? "Topográfico · 3/3"
              : plan.tipo === "morfologico"
                ? "Morfológico · 2/3"
                : "Curvas de nivel · 1/3"}
          </button>
        ))}
      </div>

      <div
        aria-labelledby={`plan-tab-${activePlan.tipo}`}
        className={`mt-3 min-h-0 overflow-hidden rounded-lg border border-border-subtle bg-slate-100 ${expanded ? "flex-1" : "h-[min(62vw,34rem)] min-h-64"}`}
        role="tabpanel"
      >
        {activePlanIsPdf ? (
          <iframe
            className="h-full w-full"
            key={activePlan.public_url}
            src={`${activePlan.public_url}#toolbar=1&navpanes=0&view=FitH`}
            title={`${activePlan.titulo} · ${activePlan.lamina}`}
          />
        ) : (
          <button
            aria-label={`Ampliar plano: ${activePlan.titulo} · ${activePlan.lamina}`}
            className="group relative flex h-full w-full items-center justify-center bg-slate-950"
            key={activePlan.public_url}
            onClick={() => setZoomOpen(true)}
            type="button"
          >
            <Image
              alt={`${activePlan.titulo} · ${activePlan.lamina}`}
              className="h-full w-full object-contain"
              height={1400}
              src={activePlan.public_url}
              unoptimized
              width={1800}
            />
            <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 px-3 py-2 text-sm font-semibold text-white">
              Ampliar plano
            </span>
          </button>
        )}
      </div>
      {expanded ? (
        <p className="mt-2 text-xs text-slate-500">
          {activePlanIsPdf
            ? "Usa los controles integrados del visor PDF o ábrelo en una pestaña completa para consultar los manzanos M-A, M-B, M-C y M-D."
            : "Usa los controles de zoom o arrastra el plano para consultar los manzanos M-A, M-B, M-C y M-D."}
        </p>
      ) : null}
      <ImageZoomModal
        imageUrl={activePlanIsPdf ? "" : activePlan.public_url}
        onClose={() => setZoomOpen(false)}
        open={zoomOpen && !activePlanIsPdf}
        title={`${activePlan.titulo} · ${activePlan.lamina}`}
      />
    </section>
  );
}
