"use client";

import Image from "next/image";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  getLotMapAnchor,
  getLotMapCalibrationsServerSnapshot,
  getLotMapCalibrationsSnapshot,
  parseLotMapCalibrations,
  saveLotMapCalibration,
  subscribeToLotMapCalibrations,
} from "@/features/lotes/lot-map-coordinates";

export default function LotMapAnchorCalibration({ manzanoCodigo, loteNumero }) {
  const baseAnchor = getLotMapAnchor(manzanoCodigo, loteNumero);
  const [draftPoint, setDraftPoint] = useState(null);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const calibrationSnapshot = useSyncExternalStore(
    subscribeToLotMapCalibrations,
    getLotMapCalibrationsSnapshot,
    getLotMapCalibrationsServerSnapshot,
  );
  const { savedPoint, storageError } = useMemo(() => {
    try {
      const current = parseLotMapCalibrations(calibrationSnapshot);
      return {
        savedPoint: current[baseAnchor?.calibrationKey] ?? null,
        storageError: "",
      };
    } catch (error) {
      return { savedPoint: null, storageError: error.message };
    }
  }, [baseAnchor?.calibrationKey, calibrationSnapshot]);
  const point = draftPoint ?? savedPoint ?? (baseAnchor ? { x: baseAnchor.x, y: baseAnchor.y } : null);

  if (!baseAnchor || !point) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
        No hay un ancla referencial definida para este manzano y número de lote.
      </p>
    );
  }

  function choosePoint(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setDraftPoint({
      x: Math.round(((event.clientX - bounds.left) / bounds.width) * 10000) / 100,
      y: Math.round(((event.clientY - bounds.top) / bounds.height) * 10000) / 100,
    });
    setMessage("");
  }

  function save() {
    try {
      const calibrations = saveLotMapCalibration(manzanoCodigo, loteNumero, point);
      setDraftPoint(calibrations[baseAnchor.calibrationKey]);
      setErrorMessage("");
      setMessage("Ancla guardada en el almacenamiento local de este navegador; no se modificó la base de datos.");
    } catch (error) {
      setErrorMessage(`No se pudo guardar la calibración local: ${error.message}`);
    }
  }

  function resetReference() {
    setDraftPoint({ x: baseAnchor.x, y: baseAnchor.y });
    setMessage("Referencia base restablecida en el formulario. Guarda para reemplazar la calibración local.");
  }

  const hasChanges = point.x !== savedPoint?.x || point.y !== savedPoint?.y;

  return (
    <section aria-labelledby="lot-map-calibration-heading" className="rounded-xl border border-sky-200 bg-sky-50/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-sky-900">Calibración referencial · local</p>
          <h2 className="mt-1 font-bold text-slate-950" id="lot-map-calibration-heading">
            Ajustar ancla de {manzanoCodigo} · Lote {loteNumero}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
            Haz clic sobre el plano para ubicar el marcador. Es una ayuda visual en este navegador, no una geometría catastral ni un cambio de datos.
          </p>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
          X {point.x.toFixed(2)}% · Y {point.y.toFixed(2)}%
        </span>
      </div>

      <button
        aria-label={`Elegir ancla cartográfica para ${manzanoCodigo}, lote ${loteNumero}`}
        className="relative mt-3 block aspect-[98/91] w-full max-w-2xl overflow-hidden rounded-lg border border-slate-300 bg-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        onClick={choosePoint}
        type="button"
      >
        <Image
          alt=""
          className="pointer-events-none object-fill"
          fill
          sizes="(max-width: 640px) 100vw, 672px"
          src="/planos/plano-topografico.png"
          unoptimized
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-10 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-amber-400 shadow-[0_0_0_3px_rgba(5,150,105,0.9)]"
          style={{ left: `${point.x}%`, top: `${point.y}%` }}
        />
      </button>

      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary text-sm" disabled={!hasChanges} onClick={save} type="button">
          Guardar solo en este navegador
        </button>
        <button className="btn-secondary text-sm" onClick={resetReference} type="button">
          Volver a referencia inicial
        </button>
      </div>
      {message ? <p className="mt-2 text-sm text-emerald-900" role="status">{message}</p> : null}
      {storageError ? <p className="mt-2 text-sm text-red-800" role="alert">No se pudo leer la calibración local: {storageError}</p> : null}
      {errorMessage ? <p className="mt-2 text-sm text-red-800" role="alert">{errorMessage}</p> : null}
    </section>
  );
}
