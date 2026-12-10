"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import LoteImageManager from "@/features/lotes/components/LoteImageManager";
import LotMapAnchorCalibration from "@/features/lotes/components/LotMapAnchorCalibration";

const availabilityLabel = {
  disponible: "Disponible",
  vendido: "Vendido",
  reservado: "Reservado",
  no_habilitado: "No habilitado",
  sin_confirmar: "Sin confirmar",
};

export default function AdminLoteDetail({ loteId, role = "owner" }) {
  const [lote, setLote] = useState(null);
  const [imagePath, setImagePath] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const endpoint = role === "topografo"
      ? `/api/v1/lotes/planos/${loteId}`
      : `/api/v1/lotes/${loteId}`;
    apiRequest(endpoint)
      .then((result) => {
        if (active) {
          setLote(result.data);
          setImagePath(result.data.imagen_path);
        }
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      });
    return () => {
      active = false;
    };
  }, [loteId, role]);

  if (errorMessage) return <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">{errorMessage}</p>;
  if (!lote) return <p className="text-slate-600" role="status">Cargando detalle del lote…</p>;

  if (role === "topografo") {
    return (
      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="bg-gradient-to-r from-emerald-950 to-emerald-800 px-6 py-7 text-white sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">{lote.manzano_codigo} · UH-12</p>
          <h1 className="mt-2 text-3xl font-bold">Lote {lote.numero}</h1>
          <p className="mt-2 text-sm text-emerald-50/85">Administración de plano o croquis individual</p>
        </header>
        <div className="p-5 sm:p-8">
          <LoteImageManager
            imagePath={imagePath}
            loteId={loteId}
            onImageChange={setImagePath}
            title={`Plano o croquis del lote ${lote.numero}, manzano ${lote.manzano_codigo}`}
          />
          <div className="mt-6">
            <LotMapAnchorCalibration loteNumero={lote.numero} manzanoCodigo={lote.manzano_codigo} />
          </div>
        </div>
      </article>
    );
  }

  const area = lote.superficie_verificada_m2 ?? lote.superficie_estimada_pdf_m2 ?? lote.superficie_m2;
  const price = lote.precio_referencia_total ?? lote.precio_lista;
  const currency = lote.moneda_referencia ?? lote.moneda;

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-end justify-between gap-4 bg-gradient-to-r from-emerald-950 to-emerald-800 px-6 py-7 text-white sm:px-8 sm:py-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">{lote.urbanizacion_nombre} · {lote.manzano_codigo}</p>
          <h1 className="mt-2 text-3xl font-bold">Lote {lote.numero}</h1>
          <p className="mt-2 text-sm text-emerald-50/85">{lote.urbanizacion_ubicacion ?? "Ubicación sin informar"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`business-status ${
            lote.disponibilidad === "disponible"
              ? "business-status-available"
              : lote.disponibilidad === "reservado"
                ? "business-status-reserved"
                : lote.disponibilidad === "vendido"
                  ? "business-status-sold"
                  : "business-status-unknown"
          }`}>
            {availabilityLabel[lote.disponibilidad] ?? "Sin informar"}
          </span>
          <Link className="inline-flex min-h-10 items-center rounded-lg border border-white/35 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10" href={`/panel/lotes/${lote.id}/editar`}>
            Editar lote
          </Link>
        </div>
      </header>
      <div className="space-y-8 p-5 sm:p-8">
        <LoteImageManager
          imagePath={imagePath}
          loteId={loteId}
          onImageChange={setImagePath}
          title={`Plano o croquis del lote ${lote.numero}, manzano ${lote.manzano_codigo}`}
        />
        <LotMapAnchorCalibration loteNumero={lote.numero} manzanoCodigo={lote.manzano_codigo} />
        <section aria-labelledby="lot-data-heading">
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Ficha registral</p>
            <h2 className="mt-1 text-xl font-bold text-slate-950" id="lot-data-heading">Datos del lote</h2>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Data label="Categoría" value={lote.categoria ?? "Sin informar"} />
            <Data label="Superficie actual" value={area == null ? "Sin informar" : `${area} m²`} />
            <Data label="Superficie verificada" value={lote.superficie_verificada_m2 == null ? "Sin informar" : `${lote.superficie_verificada_m2} m²`} />
            <Data label="Procedencia de superficie" value={lote.superficie_verificada_m2 != null ? "Verificada por propietario" : lote.superficies_procedencia ?? "Sin informar"} />
            <Data label="Precio por m²" value={lote.precio_por_m2 == null ? "Sin informar" : `${currency ?? "Moneda sin informar"} ${lote.precio_por_m2}`} />
            <Data label="Precio total de referencia" value={price == null ? "Sin informar" : `${currency ?? "Moneda sin informar"} ${price}`} />
            <Data label="Habilitación comercial" value={lote.habilitado_para_venta == null ? "Sin confirmar" : lote.habilitado_para_venta ? "Habilitado" : "No habilitado"} />
            <Data label="Disponibilidad calculada" value={availabilityLabel[lote.disponibilidad] ?? "Sin informar"} />
            <Data label="Observaciones internas" value={lote.observaciones ?? "Sin informar"} />
          </dl>
        </section>
        {lote.superficie_estimada_pdf_m2 != null ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            Estimación original del plano PDF: {lote.superficie_estimada_pdf_m2} m². Se conserva aunque exista una superficie verificada.
          </p>
        ) : null}
        <section aria-labelledby="lot-sides-heading">
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Geometría</p>
            <h2 className="mt-1 text-xl font-bold text-slate-950" id="lot-sides-heading">Lados y procedencia</h2>
          </div>
          {lote.lados.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr><th className="px-3 py-3">Orden</th><th className="px-3 py-3">Cota de plano</th><th className="px-3 py-3">Longitud</th><th className="px-3 py-3">Procedencia</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lote.lados.map((side) => (
                    <tr key={side.orden}>
                      <td className="px-3 py-3 font-semibold">{side.orden}</td>
                      <td className="px-3 py-3">{side.cota_plano_m == null ? "Sin informar" : `${side.cota_plano_m} m`}</td>
                      <td className="px-3 py-3">{side.longitud_m == null ? "Sin informar" : `${side.longitud_m} m`}</td>
                      <td className="px-3 py-3">{side.longitud_procedencia ?? (side.longitud_estimada_pdf_m == null ? "Sin informar" : "Longitud estimada del PDF")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No hay lados registrados.</p>}
        </section>
      </div>
    </article>
  );
}

function Data({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words font-semibold leading-6 text-slate-900">{value}</dd>
    </div>
  );
}
