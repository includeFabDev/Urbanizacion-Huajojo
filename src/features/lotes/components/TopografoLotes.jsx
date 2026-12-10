"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";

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
          <Link
            className="rounded-xl border border-border-subtle bg-white p-4 shadow-sm transition hover:border-brand"
            href={`/panel/lotes/${lot.id}`}
            key={lot.id}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-brand">{lot.manzano_codigo}</p>
            <p className="mt-1 font-semibold text-slate-900">Lote {lot.numero}</p>
            <p className="mt-2 text-xs text-slate-600">{lot.imagen_path ? "Plano/croquis cargado" : "Sin plano/croquis individual"}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
