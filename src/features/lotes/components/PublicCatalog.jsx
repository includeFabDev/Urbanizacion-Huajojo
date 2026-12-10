"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import LoteImageDisplay from "@/features/lotes/components/LoteImageDisplay";
import UrbanizacionPlanosViewer from "@/features/lotes/components/UrbanizacionPlanosViewer";

const PAGE_SIZE = 12;
const INITIAL_FILTERS = {
  q: "",
  manzano_id: "",
  categoria: "",
  area_min: "",
  area_max: "",
  precio_min: "",
  precio_max: "",
};

export default function PublicCatalog() {
  const [manzanos, setManzanos] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [items, setItems] = useState([]);
  const [mapLots, setMapLots] = useState([]);
  const [mapLotsError, setMapLotsError] = useState("");
  const [focusRequest, setFocusRequest] = useState(null);
  const [blockCounts, setBlockCounts] = useState({});
  const [countsError, setCountsError] = useState("");
  const [meta, setMeta] = useState({ page: 1, total: 0, total_pages: 0 });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const load = useCallback(async (page = 1, values = INITIAL_FILTERS) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        order_by: "manzano",
        order: "asc",
      });
      for (const [key, value] of Object.entries(values)) {
        if (value) params.set(key, value);
      }
      const result = await apiRequest(`/api/v1/public/lotes?${params}`);
      setItems(result.data);
      setMeta(result.meta);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (manzanos.length === 0) return undefined;
    let active = true;
    const paramsFor = (manzanoId) => {
      const params = new URLSearchParams({
        page: "1",
        page_size: "1",
        order_by: "manzano",
        order: "asc",
      });
      if (manzanoId) params.set("manzano_id", manzanoId);
      return params;
    };
    Promise.all([
      apiRequest(`/api/v1/public/lotes?${paramsFor("").toString()}`),
      ...manzanos.map((item) =>
        apiRequest(`/api/v1/public/lotes?${paramsFor(item.id).toString()}`),
      ),
    ])
      .then(([allResult, ...blockResults]) => {
        if (!active) return;
        const counts = { Todos: allResult.meta.total };
        manzanos.forEach((item, index) => {
          counts[item.codigo] = blockResults[index].meta.total;
        });
        setBlockCounts(counts);
      })
      .catch((error) => {
        if (active) setCountsError(error.message);
      });
    return () => {
      active = false;
    };
  }, [manzanos]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: "1",
      page_size: String(PAGE_SIZE),
      order_by: "manzano",
      order: "asc",
    });
    Promise.all([
      apiRequest("/api/v1/public/manzanos"),
      apiRequest(`/api/v1/public/lotes?${params}`),
    ])
      .then(([manzanoResult, lotesResult]) => {
        if (!active) return;
        setManzanos(manzanoResult.data);
        setItems(lotesResult.data);
        setMeta(lotesResult.meta);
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

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      page: "1",
      page_size: "100",
      order_by: "manzano",
      order: "asc",
    });
    apiRequest(`/api/v1/public/lotes?${params}`)
      .then((result) => {
        if (active) {
          setMapLots(result.data);
          setMapLotsError("");
        }
      })
      .catch((error) => {
        if (active) setMapLotsError(error.message);
      });
    return () => {
      active = false;
    };
  }, []);

  function change(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function submit(event) {
    event.preventDefault();
    setAppliedFilters(filters);
    load(1, filters);
  }

  function clear() {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    load(1, INITIAL_FILTERS);
  }

  function selectBlock(code) {
    const manzanoId = code
      ? manzanos.find((item) => item.codigo === code)?.id ?? ""
      : "";
    const nextApplied = { ...appliedFilters, manzano_id: manzanoId };
    setAppliedFilters(nextApplied);
    setFilters((current) => ({ ...current, manzano_id: manzanoId }));
    load(1, nextApplied);
  }

  function locateLot(lot) {
    setFocusRequest((current) => ({
      manzanoCodigo: lot.manzano_codigo,
      loteNumero: lot.numero,
      requestId: (current?.requestId ?? 0) + 1,
    }));
  }

  const activeBlock = manzanos.find((item) => item.id === appliedFilters.manzano_id)?.codigo ?? "Todos";

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-700 px-5 py-7 text-white shadow-xl shadow-emerald-950/10 sm:px-8 sm:py-9">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 size-72 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-8 size-48 rounded-full border border-white/10" />
        <div className="relative">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link className="text-sm font-bold text-white/90 hover:text-white" href="/">Urbanización Huajojó</Link>
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-50">
              Trinidad · Beni
            </span>
          </div>
          <p className="mt-7 text-xs font-bold uppercase tracking-[0.16em] text-emerald-100">Catálogo público</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Lotes disponibles</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50/90 sm:text-base">
            Explora los terrenos habilitados para la venta, consulta medidas y revisa la distribución de los manzanos.
          </p>
        </div>
      </header>

      <div className="mb-7" id="planos">
        <UrbanizacionPlanosViewer focusRequest={focusRequest} lots={mapLots} lotsError={mapLotsError} />
      </div>

      <section aria-label="Filtrar lotes disponibles por manzano" className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Explora por manzano</h2>
            <p className="mt-1 text-xs text-slate-500">Conteo de lotes disponibles en el catálogo.</p>
          </div>
          {countsError ? (
            <p className="text-xs text-amber-800" role="status">
              No se pudieron cargar algunos conteos: {countsError}
            </p>
          ) : null}
        </div>
        <div aria-label="Manzanos disponibles" className="mt-4 flex gap-2 overflow-x-auto pb-1" role="tablist">
          {["Todos", ...manzanos.map((item) => item.codigo)].map((code) => {
            const selected = activeBlock === code;
            return (
              <button
                aria-selected={selected}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                  selected
                    ? "bg-emerald-900 text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
                }`}
                key={code}
                onClick={() => selectBlock(code === "Todos" ? "" : code)}
                role="tab"
                type="button"
              >
                {code}
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${selected ? "bg-white/15 text-white" : "bg-white text-slate-600"}`}>
                  {blockCounts[code] ?? "—"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <form className="form-card mb-7 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={submit}>
        <label className="form-label">
          Buscar lote o manzano
          <input className="form-control" onChange={(event) => change("q", event.target.value)} value={filters.q} />
        </label>
        <label className="form-label">
          Manzano
          <select className="form-control" onChange={(event) => change("manzano_id", event.target.value)} value={filters.manzano_id}>
            <option value="">Todos</option>
            {manzanos.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}
          </select>
        </label>
        <label className="form-label">
          Categoría
          <select className="form-control" onChange={(event) => change("categoria", event.target.value)} value={filters.categoria}>
            <option value="">Todas</option>
            <option value="REGULAR">Regular</option>
            <option value="VIS">VIS</option>
          </select>
        </label>
        <FilterField label="Superficie mínima (m²)" onChange={(value) => change("area_min", value)} value={filters.area_min} />
        <FilterField label="Superficie máxima (m²)" onChange={(value) => change("area_max", value)} value={filters.area_max} />
        <FilterField label="Precio mínimo" onChange={(value) => change("precio_min", value)} value={filters.precio_min} />
        <FilterField label="Precio máximo" onChange={(value) => change("precio_max", value)} value={filters.precio_max} />
        <div className="form-actions sm:col-span-2 lg:col-span-4">
          <button className="btn-primary" type="submit">Buscar</button>
          <button className="btn-secondary" onClick={clear} type="button">Limpiar</button>
        </div>
      </form>

      {errorMessage ?       <p className="form-alert mb-4" role="alert">{errorMessage}</p> : null}
      {loading ? <p className="py-12 text-center text-slate-600" role="status">Cargando catálogo…</p> : null}
      {!loading && !errorMessage && items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600 sm:p-10">
          No se encontraron lotes con los filtros seleccionados.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((lot) => {
          const area = lot.superficie_verificada_m2 ?? lot.superficie_estimada_pdf_m2 ?? lot.superficie_m2;
          const total = lot.precio_referencia_total ?? lot.precio_lista;
          const currency = lot.moneda_referencia ?? lot.moneda;
          return (
            <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg" key={lot.id}>
              <LoteImageDisplay
                alt={`Imagen o croquis del lote ${lot.numero}, manzano ${lot.manzano_codigo}`}
                compact
                imagePath={lot.imagen_path}
              />
              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">{lot.urbanizacion_nombre} · {lot.manzano_codigo}</p>
                  <span className="business-status business-status-available">Disponible</span>
                </div>
                <h2 className="mt-2 text-xl font-bold text-slate-950">Lote {lot.numero}</h2>
                <p className="mt-1 text-sm text-slate-600">{lot.categoria ?? "Categoría sin informar"}</p>
                <dl className="mt-5 space-y-3 text-sm">
                  <Data label="Superficie" value={area == null ? "Sin informar" : `${area} m²`} />
                  {area != null && lot.superficie_verificada_m2 == null ? (
                    <p className="form-alert mt-2 py-2 text-xs" data-tone="warning">{surfaceProvenance(lot)}</p>
                  ) : null}
                  <Data label="Precio total de referencia" value={total == null ? "Sin informar" : `${currency ?? "Moneda sin informar"} ${total}`} />
                  {lot.precio_por_m2 != null ? <Data label="Precio por m²" value={`${currency ?? "Moneda sin informar"} ${lot.precio_por_m2}`} /> : null}
                </dl>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <Link className="inline-flex min-h-10 items-center font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950" href={`/lotes/${lot.id}`}>
                    Ver características y medidas →
                  </Link>
                  <button
                    className="inline-flex min-h-10 items-center rounded-lg border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
                    onClick={() => locateLot(lot)}
                    type="button"
                  >
                    Ubicar en el plano
                  </button>
                  <a
                    aria-label={`Consultar por WhatsApp el lote ${lot.numero} del manzano ${lot.manzano_codigo}`}
                    className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100"
                    href={whatsappUrl(lot)}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <WhatsAppIcon />
                    Consultar
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {!loading && meta.total_pages > 1 ? (
        <div className="mt-8 flex items-center justify-between">
          <button className="btn-secondary min-h-10 px-3 py-2 text-sm" disabled={meta.page <= 1} onClick={() => load(meta.page - 1, appliedFilters)} type="button">Anterior</button>
          <p aria-live="polite" className="text-sm text-slate-600">Página {meta.page} de {meta.total_pages}</p>
          <button className="btn-secondary min-h-10 px-3 py-2 text-sm" disabled={meta.page >= meta.total_pages} onClick={() => load(meta.page + 1, appliedFilters)} type="button">Siguiente</button>
        </div>
      ) : null}
    </main>
  );
}

function surfaceProvenance(lot) {
  if (lot.superficie_estimada_pdf_m2 != null) {
    return "Superficie estimada desde el plano PDF; pendiente de verificación.";
  }
  return lot.superficies_procedencia ?? "Superficie informada, pendiente de verificación.";
}

function FilterField({ label, onChange, value }) {
  return (
    <label className="form-label">
      {label}
      <input className="form-control" inputMode="decimal" onChange={(event) => onChange(event.target.value)} value={value} />
    </label>
  );
}

function Data({ label, value }) {
  return <div><dt className="text-slate-500">{label}</dt><dd className="mt-0.5 font-semibold text-slate-900">{value}</dd></div>;
}

function whatsappUrl(lot) {
  const message = `Hola, quisiera consultar disponibilidad y detalles del lote ${lot.numero} del manzano ${lot.manzano_codigo} en la Urbanización Huajojó.`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function WhatsAppIcon() {
  return (
    <svg aria-hidden="true" className="size-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.42 15.1L2 22l5.06-1.58A10 10 0 1 0 12.04 2Zm0 18.18a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3 .94.97-2.92-.2-.3a8.18 8.18 0 1 1 6.71 3.6Zm4.5-6.12c-.25-.13-1.48-.73-1.71-.81-.23-.08-.4-.13-.57.13-.17.25-.65.81-.8.98-.14.17-.29.19-.54.06-.25-.13-1.05-.39-2-.1-.74-.65-1.24-1.45-1.39-1.7-.14-.25-.02-.39.11-.52.11-.11.25-.29.38-.44.12-.14.16-.25.25-.42.08-.17.04-.31-.02-.44-.07-.12-.57-1.37-.78-1.88-.2-.5-.41-.43-.57-.44h-.49c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.43 1.03 2.6c.12.17 1.76 2.69 4.26 3.77.6.26 1.07.41 1.44.52.6.19 1.14.16 1.57.1.48-.07 1.48-.61 1.69-1.2.21-.58.21-1.08.15-1.19-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  );
}
