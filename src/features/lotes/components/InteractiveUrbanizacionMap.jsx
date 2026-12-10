"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/api/client";
import {
  applyLotMapCalibrations,
  clampMapZoom,
  getAllLotMapAnchors,
  getLotMapCalibrationsServerSnapshot,
  getLotMapCalibrationsSnapshot,
  getMapFocusOffset,
  getZoomedMapOffset,
  parseLotMapCalibrations,
  subscribeToLotMapCalibrations,
} from "@/features/lotes/lot-map-coordinates";
import { resolveUrbanizacionPlanos } from "@/features/lotes/urbanization-plans";
import {
  getMapLayerBlendMode,
  getMapViewConfiguration,
  MAP_VIEW_MODES,
} from "@/features/lotes/map-view-modes";
import ImageZoomModal from "@/features/lotes/components/ImageZoomModal";

const PLAN_IMAGES = {
  topografico: "/planos/plano-topografico.png",
  morfologico: "/planos/plano-morfologico.png",
  curvas_nivel: "/planos/plano-curvas-nivel.png",
};

const LEVELS = [
  {
    tipo: "morfologico",
    label: "Nivel 02 · Morfológico / satelital · 2/3",
  },
  {
    tipo: "topografico",
    label: "Nivel 01 · Topográfico y linderos · 3/3",
  },
  {
    tipo: "curvas_nivel",
    label: "Nivel 03 · Curvas de nivel · 1/3",
  },
];

const INITIAL_VISIBILITY = {
  topografico: true,
  morfologico: false,
  curvas_nivel: false,
  lotes: true,
};

const INITIAL_OPACITY = {
  topografico: 1,
  morfologico: 0.6,
  curvas_nivel: 0.7,
};

function isImageUrl(url) {
  return /\.(?:png|jpe?g|webp)(?:[?#]|$)/i.test(String(url));
}

function imageUrlForPlan(plan) {
  return isImageUrl(plan.public_url) ? plan.public_url : PLAN_IMAGES[plan.tipo];
}

function availabilityClasses(lot) {
  switch (lot.disponibilidad ?? "disponible") {
    case "reservado":
      return "border-amber-700 bg-amber-400 text-amber-950";
    case "vendido":
      return "border-slate-600 bg-slate-400 text-slate-950";
    case "disponible":
      return "border-emerald-700 bg-emerald-400 text-emerald-950";
    default:
      return "border-slate-400 bg-slate-200 text-slate-800";
  }
}

function lotAvailabilityLabel(lot) {
  switch (lot.disponibilidad) {
    case "reservado":
      return "Reservado";
    case "vendido":
      return "Vendido";
    case "disponible":
    default:
      return "Disponible en el catálogo";
  }
}

function lotPrice(lot) {
  const amount = lot.precio_referencia_total ?? lot.precio_lista;
  const currency = lot.moneda_referencia ?? lot.moneda;
  return amount == null ? "Sin informar" : `${currency ?? "Moneda sin informar"} ${amount}`;
}

function whatsappUrl(lot) {
  const text = `Hola, quisiera consultar disponibilidad y detalles del lote ${lot.numero} del manzano ${lot.manzanoCodigo} en la Urbanización Huajojó.`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export default function InteractiveUrbanizacionMap({ lots = [], focusRequest = null, lotsError = "" }) {
  const [plans, setPlans] = useState(() => resolveUrbanizacionPlanos());
  const [planError, setPlanError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [visibility, setVisibility] = useState(INITIAL_VISIBILITY);
  const [opacity, setOpacity] = useState(INITIAL_OPACITY);
  const [viewMode, setViewMode] = useState("topografico");
  const [activeType, setActiveType] = useState("topografico");
  const [selectedBlock, setSelectedBlock] = useState("M-A");
  const [selectedNumber, setSelectedNumber] = useState("");
  const [selectedLot, setSelectedLot] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pointerLocation, setPointerLocation] = useState(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [interactionMessage, setInteractionMessage] = useState("");
  const viewportRef = useRef(null);
  const sectionRef = useRef(null);
  const dragRef = useRef(null);
  const calibrationSnapshot = useSyncExternalStore(
    subscribeToLotMapCalibrations,
    getLotMapCalibrationsSnapshot,
    getLotMapCalibrationsServerSnapshot,
  );
  const { calibrations, calibrationError } = useMemo(() => {
    try {
      return { calibrations: parseLotMapCalibrations(calibrationSnapshot), calibrationError: "" };
    } catch (error) {
      return { calibrations: {}, calibrationError: `No se pudieron leer las calibraciones locales: ${error.message}` };
    }
  }, [calibrationSnapshot]);

  useEffect(() => {
    let active = true;
    apiRequest("/api/v1/urbanizacion/planos")
      .then((result) => {
        if (active) setPlans(result.data?.length ? result.data : resolveUrbanizacionPlanos());
      })
      .catch((error) => {
        if (active) setPlanError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const anchors = useMemo(
    () => applyLotMapCalibrations(getAllLotMapAnchors(lots), calibrations),
    [lots, calibrations],
  );
  const lotsInBlock = useMemo(
    () => anchors.filter((lot) => lot.manzanoCodigo === selectedBlock),
    [anchors, selectedBlock],
  );
  const selectedNumberValue = lotsInBlock.some((lot) => String(lot.loteNumero) === selectedNumber)
    ? selectedNumber
    : String(lotsInBlock[0]?.loteNumero ?? "");
  const chosenLot = lotsInBlock.find((lot) => String(lot.loteNumero) === selectedNumberValue) ?? null;
  const activePlan = plans.find((plan) => plan.tipo === activeType) ?? plans[0];
  const activeImageUrl = imageUrlForPlan(activePlan);
  const activePlanIsImage = isImageUrl(activePlan.public_url);
  const activeLevelCount = Object.values(visibility).filter(Boolean).length;

  const focusAnchor = useCallback((lot) => {
    const viewport = viewportRef.current;
    if (!viewport || !lot) return;
    const targetZoom = 2.6;
    const bounds = viewport.getBoundingClientRect();
    setSelectedBlock(lot.manzanoCodigo);
    setSelectedNumber(String(lot.loteNumero));
    setSelectedLot(lot);
    setInteractionMessage("");
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setZoom(targetZoom);
    setOffset(getMapFocusOffset(lot, bounds.width, bounds.height, targetZoom));
  }, []);

  useEffect(() => {
    if (!focusRequest) return;
    const target = anchors.find((lot) =>
      lot.manzanoCodigo === String(focusRequest.manzanoCodigo ?? "").toUpperCase()
      && lot.loteNumero === Number(focusRequest.loteNumero),
    );
    if (target) focusAnchor(target);
  }, [anchors, focusAnchor, focusRequest]);

  function setLevelVisible(level, checked) {
    setViewMode("personalizada");
    setVisibility((current) => ({ ...current, [level]: checked }));
  }

  function updateOpacity(level, value) {
    setViewMode("personalizada");
    setOpacity((current) => ({ ...current, [level]: Number(value) / 100 }));
  }

  function activateViewMode(mode) {
    const configuration = getMapViewConfiguration(mode);
    setViewMode(mode);
    setActiveType(configuration.activeType);
    setVisibility(configuration.visibility);
    setOpacity(configuration.opacity);
  }

  function focusSelectedLot() {
    if (chosenLot) {
      focusAnchor(chosenLot);
    } else {
      setInteractionMessage("No hay un lote disponible con ancla en esta selección.");
    }
  }

  function zoomTo(nextZoom, pointerX, pointerY) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const boundedZoom = clampMapZoom(nextZoom);
    setOffset(getZoomedMapOffset(
      offset,
      zoom,
      boundedZoom,
      pointerX ?? bounds.width / 2,
      pointerY ?? bounds.height / 2,
      bounds.width,
      bounds.height,
    ));
    setZoom(boundedZoom);
  }

  function fitView() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setSelectedLot(null);
  }

  function startPan(event) {
    if (zoom <= 1 || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offset,
    };
    setIsDragging(true);
  }

  function pan(event) {
    const drag = dragRef.current;
    const viewport = viewportRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !viewport) return;
    const bounds = viewport.getBoundingClientRect();
    setOffset({
      x: Math.min(0, Math.max(bounds.width * (1 - zoom), drag.offset.x + event.clientX - drag.startX)),
      y: Math.min(0, Math.max(bounds.height * (1 - zoom), drag.offset.y + event.clientY - drag.startY)),
    });
  }

  function stopPan(event) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setIsDragging(false);
    }
  }

  function updatePointerLocation(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPointerLocation({
      x: Math.round(((event.clientX - bounds.left) / bounds.width) * 100),
      y: Math.round(((event.clientY - bounds.top) / bounds.height) * 100),
    });
  }

  function zoomWithWheel(event) {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    zoomTo(
      zoom + (event.deltaY < 0 ? 0.2 : -0.2),
      event.clientX - bounds.left,
      event.clientY - bounds.top,
    );
  }

  return (
    <section
      aria-labelledby="interactive-map-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      id="interactive-urbanizacion-map"
      ref={sectionRef}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Visor cartográfico · consulta pública</p>
          <h2 className="mt-1 text-xl font-bold text-slate-950" id="interactive-map-heading">
            Distribución de lotes y planos oficiales
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
            Explora las láminas superpuestas, busca un lote disponible y amplía su ubicación referencial.
          </p>
        </div>
        <button
          className="btn-secondary text-sm"
          onClick={() => setZoomOpen(true)}
          type="button"
        >
          Ampliar lámina activa
        </button>
      </header>

      {planError ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
          No se pudo consultar la versión actualizada de los planos; se mantienen las láminas base. {planError}
        </p>
      ) : null}
      {lotsError ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
          No se pudieron cargar las ubicaciones de los lotes disponibles: {lotsError}
        </p>
      ) : null}
      {calibrationError ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">{calibrationError}</p>
      ) : null}

      <div className="mt-4 grid gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="form-label">
          Manzano
          <select
            className="form-control bg-white"
            onChange={(event) => {
              setSelectedBlock(event.target.value);
              setSelectedLot(null);
            }}
            value={selectedBlock}
          >
            {["M-A", "M-B", "M-C", "M-D"].map((code) => (
              <option key={code} value={code}>{code}</option>
            ))}
          </select>
        </label>
        <label className="form-label">
          Lote disponible
          <select
            className="form-control bg-white"
            onChange={(event) => {
              setSelectedNumber(event.target.value);
              setSelectedLot(null);
            }}
            value={selectedNumberValue}
          >
            {!lotsInBlock.length ? <option value="">Sin lotes disponibles</option> : null}
            {lotsInBlock.map((lot) => (
              <option key={lot.id} value={lot.loteNumero}>Lote {lot.loteNumero}</option>
            ))}
          </select>
        </label>
        <button
          className="btn-primary min-h-11"
          disabled={!chosenLot}
          onClick={focusSelectedLot}
          type="button"
        >
          Enfocar lote
        </button>
      </div>
      {interactionMessage ? <p className="mt-2 text-sm text-amber-800" role="status">{interactionMessage}</p> : null}

      <div aria-label="Modos de visualización" className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group">
        {MAP_VIEW_MODES.map((mode) => (
          <button
            aria-pressed={viewMode === mode.tipo}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              viewMode === mode.tipo
                ? "bg-emerald-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-950"
            }`}
            key={mode.tipo}
            onClick={() => activateViewMode(mode.tipo)}
            type="button"
          >
            {mode.label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0">
          <div
            aria-label="Mapa interactivo. Usa la rueda para acercar, los controles para cambiar el zoom y arrastra para desplazarte."
            className={`relative isolate mx-auto max-w-5xl touch-none overflow-hidden rounded-xl border border-slate-600 bg-slate-900 shadow-[inset_0_0_36px_rgba(2,6,23,0.72),0_16px_34px_rgba(15,23,42,0.28)] ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"}`}
            onPointerCancel={stopPan}
            onPointerDown={startPan}
            onPointerLeave={() => setPointerLocation(null)}
            onPointerMove={(event) => {
              updatePointerLocation(event);
              pan(event);
            }}
            onPointerUp={stopPan}
            onWheel={zoomWithWheel}
            ref={viewportRef}
            role="group"
            style={{ aspectRatio: "3920 / 3640", width: "min(100%, 92vh)" }}
          >
            <div
              className="absolute inset-0"
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                transformOrigin: "0 0",
                transition: isDragging ? "none" : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {LEVELS.map((level) => {
                const plan = plans.find((item) => item.tipo === level.tipo) ?? resolveUrbanizacionPlanos().find((item) => item.tipo === level.tipo);
                return (
                  <Image
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full select-none"
                    fill
                    key={level.tipo}
                    priority={level.tipo === "topografico"}
                    src={imageUrlForPlan(plan)}
                    style={{
                      mixBlendMode: getMapLayerBlendMode(level.tipo, visibility),
                      objectFit: "fill",
                      opacity: visibility[level.tipo] ? opacity[level.tipo] : 0,
                      pointerEvents: "none",
                    }}
                    unoptimized
                  />
                );
              })}

              {visibility.lotes ? (
                <div aria-label="Lotes disponibles en el catálogo" className="absolute inset-0">
                  {anchors.map((lot) => {
                    const selected = selectedLot?.calibrationKey === lot.calibrationKey;
                    const showLabel = zoom >= 1.6 || selected;
                    return (
                      <button
                        aria-label={`Ubicar ${lot.manzanoCodigo}, lote ${lot.loteNumero}`}
                        aria-pressed={selected}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow-sm transition duration-200 hover:z-10 hover:scale-125 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          availabilityClasses(lot)
                        } ${showLabel ? "rounded-md px-1 text-[10px] font-black leading-none" : "rounded-full"} ${
                          selected ? "z-10 ring-[3px] ring-amber-300 ring-offset-2 ring-offset-slate-900 shadow-[0_0_18px_rgba(251,191,36,0.95)] motion-safe:animate-pulse" : ""
                        }`}
                        key={lot.calibrationKey}
                        onClick={(event) => {
                          event.stopPropagation();
                          focusAnchor(lot);
                        }}
                        onPointerDown={(event) => event.stopPropagation()}
                        style={{
                          height: showLabel ? "1.5rem" : `max(${lot.h}%, 1rem)`,
                          left: `${lot.x}%`,
                          minWidth: showLabel ? "1.5rem" : undefined,
                          paddingInline: showLabel ? "0.25rem" : "0",
                          width: showLabel ? "auto" : `max(${lot.w}%, 1rem)`,
                          top: `${lot.y}%`,
                        }}
                        title={`${lot.manzanoCodigo} · Lote ${lot.loteNumero}${lot.needsCalibration ? " · ancla por calibrar" : ""}`}
                        type="button"
                      >
                        {showLabel ? lot.loteNumero : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div aria-label="Controles de zoom del mapa" className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/90 p-1.5 text-white shadow-xl backdrop-blur-sm" onPointerDown={(event) => event.stopPropagation()} role="group">
              <button aria-label="Alejar mapa" className="rounded-lg border border-white/20 px-3 py-1.5 text-lg font-bold text-white transition hover:bg-white/15" onClick={() => zoomTo(zoom - 0.25)} type="button">−</button>
              <output aria-live="polite" className="min-w-14 text-center text-sm font-bold tabular-nums text-white">{Math.round(zoom * 100)}%</output>
              <button aria-label="Acercar mapa" className="rounded-lg border border-white/20 px-3 py-1.5 text-lg font-bold text-white transition hover:bg-white/15" onClick={() => zoomTo(zoom + 0.25)} type="button">+</button>
              <button className="rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15" onClick={fitView} type="button">Encuadre</button>
            </div>

            {selectedLot ? (
              <section
                aria-labelledby="map-feature-heading"
                className="absolute bottom-3 right-3 z-30 w-72 max-w-[calc(100%-1.5rem)] rounded-xl border border-emerald-200/80 bg-white/95 p-3.5 text-slate-950 shadow-2xl backdrop-blur-sm"
                onPointerDown={(event) => event.stopPropagation()}
              >
                <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-800">Propiedades del elemento</p>
                <h3 className="mt-0.5 text-base font-bold" id="map-feature-heading">
                  {selectedLot.manzanoCodigo} · Lote {selectedLot.loteNumero}
                </h3>
                <dl className="mt-2 space-y-1.5 text-xs">
                  <MapProperty label="Superficie" value={selectedLot.superficie_verificada_m2 ?? selectedLot.superficie_estimada_pdf_m2 ?? selectedLot.superficie_m2} unit="m²" />
                  <MapProperty label="Categoría" value={selectedLot.categoria} />
                  <MapProperty label="Estado" value={lotAvailabilityLabel(selectedLot)} />
                  <MapProperty label="Precio" value={lotPrice(selectedLot)} />
                </dl>
                {selectedLot.needsCalibration ? (
                  <p className="mt-2 text-[10px] leading-4 text-amber-900">
                    Ancla referencial sin correspondencia catastral verificada.
                  </p>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <Link className="btn-primary min-h-9 flex-1 justify-center px-2 py-1.5 text-[11px]" href={`/lotes/${selectedLot.id}`}>
                    Ver detalle y cuotas
                  </Link>
                  <a className="btn-secondary min-h-9 flex-1 justify-center px-2 py-1.5 text-xs" href={whatsappUrl(selectedLot)} rel="noreferrer" target="_blank">
                    WhatsApp
                  </a>
                </div>
              </section>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <div aria-live="polite" className="text-xs font-medium text-slate-700">
              Zoom {Math.round(zoom * 100)}% · Puntero: {pointerLocation ? `X ${pointerLocation.x}% · Y ${pointerLocation.y}%` : "—"}
              <span className="mx-2 text-slate-300">|</span>
              {activeLevelCount} niveles activos
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <section aria-labelledby="map-levels-heading" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-bold text-slate-900" id="map-levels-heading">Niveles · Level Display</h3>
            <div className="mt-3 space-y-4">
              {LEVELS.map((level, index) => (
                <div className="border-b border-slate-200 pb-3 last:border-0 last:pb-0" key={level.tipo}>
                  <label className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-800">
                    <input
                      checked={visibility[level.tipo]}
                      className="mt-1 accent-emerald-800"
                      onChange={(event) => setLevelVisible(level.tipo, event.target.checked)}
                      type="checkbox"
                    />
                    <span>{level.label}</span>
                  </label>
                  <label className="mt-2 block pl-5 text-xs text-slate-600">
                    Opacidad · {Math.round(opacity[level.tipo] * 100)}%
                    <input
                      aria-label={`Opacidad del ${level.label}`}
                      className="mt-1 block w-full accent-emerald-800"
                      max="100"
                      min="0"
                      onChange={(event) => updateOpacity(level.tipo, event.target.value)}
                      type="range"
                      value={Math.round(opacity[level.tipo] * 100)}
                    />
                  </label>
                </div>
              ))}
              <label className="flex items-start gap-2 text-xs font-semibold leading-5 text-slate-800">
                <input
                  checked={visibility.lotes}
                  className="mt-1 accent-emerald-800"
                  onChange={(event) => setLevelVisible("lotes", event.target.checked)}
                  type="checkbox"
                />
                <span>Nivel 04 · Entidades de lotes del catálogo</span>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-emerald-500" />Disponible</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-amber-400" />Reservado</span>
              <span className="inline-flex items-center gap-1"><i className="size-2.5 rounded-full bg-slate-400" />Vendido/no publicado</span>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              El catálogo público solo entrega lotes disponibles; no se infiere el estado de los demás.
            </p>
          </section>

          <section aria-labelledby="map-layer-document-heading" className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-bold text-slate-900" id="map-layer-document-heading">
              {activePlan.titulo}
            </h3>
            <p className="mt-1 text-xs text-slate-600">{activePlan.lamina}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn-secondary text-xs" download={activePlan.downloadName} href={activePlan.public_url}>
                Descargar original
              </a>
              {!activePlanIsImage ? (
                <a className="btn-secondary text-xs" href={activePlan.public_url} rel="noreferrer" target="_blank">
                  Abrir PDF en pantalla completa ↗
                </a>
              ) : null}
            </div>
            {activePlanIsImage ? (
              <p className="mt-3 text-xs leading-5 text-amber-800">
                Lámina subida como imagen; su encuadre no se georreferencia automáticamente con las otras capas.
              </p>
            ) : null}
          </section>

          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs leading-5 text-slate-600">
            {selectedLot
              ? "La ficha del lote seleccionado está fijada sobre el lienzo."
              : "Selecciona un marcador del plano para abrir su ficha flotante."}
          </p>
        </aside>
      </div>

      <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">
        Las tres láminas oficiales rasterizadas comparten un encuadre UTM referencial. Los marcadores se derivan de etiquetas del plano y del inventario importado; no representan una geometría catastral certificada. Los anclajes guardados desde el panel solo persisten en este navegador.
      </p>

      <ImageZoomModal
        imageUrl={activeImageUrl}
        onClose={() => setZoomOpen(false)}
        open={zoomOpen}
        title={`${activePlan.titulo} · ${activePlan.lamina}`}
      />
    </section>
  );
}

function MapProperty({ label, unit, value }) {
  const rendered = value == null || value === ""
    ? "Sin informar"
    : `${value}${unit ? ` ${unit}` : ""}`;
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-right font-semibold text-slate-900">{rendered}</dd>
    </div>
  );
}
