"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import LoteImageDisplay from "@/features/lotes/components/LoteImageDisplay";

export default function TopografoLotes() {
  const [lots, setLots] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest("/api/v1/lotes/planos")
      .then((result) => {
        if (active) setLots(result.data);
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">UH-12</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Planos y croquis individuales de lotes</h2>
        <p className="mt-2 text-sm text-slate-600">Selecciona un lote para administrar su plano o croquis.</p>
      </div>
      {errorMessage ? <p className="form-alert" role="alert">{errorMessage}</p> : null}
      {loading ? <p className="text-slate-600" role="status">Cargando lotes…</p> : null}
      {!loading && !errorMessage && lots.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-slate-600">No hay lotes registrados.</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lots.map((lot) => (
          <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md" key={lot.id}>
            {lot.imagen_path ? (
              <LoteImageDisplay
                alt={`Plano o croquis del lote ${lot.numero}, manzano ${lot.manzano_codigo}`}
                compact
                imagePath={lot.imagen_path}
              />
            ) : (
              <div className="flex h-44 flex-col items-center justify-center gap-2 bg-slate-50 text-slate-500">
                <svg aria-hidden="true" className="size-8 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                  <rect height="16" rx="2" width="18" x="3" y="4" />
                  <path d="m3 15 5-5 4 4 3-3 6 6M8 8h.01" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="text-xs font-medium">Sin croquis individual</span>
              </div>
            )}
            <div className="p-4">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-800">{lot.manzano_codigo}</p>
              <h3 className="mt-1 text-lg font-bold text-slate-950">Lote {lot.numero}</h3>
              <p className="mt-1 text-xs text-slate-600">{lot.imagen_path ? "Plano/croquis cargado" : "Pendiente de registrar"}</p>
              <Link className="mt-4 inline-flex min-h-9 items-center font-semibold text-emerald-800 underline underline-offset-2" href={`/panel/lotes/${lot.id}`}>
                Administrar plano →
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
