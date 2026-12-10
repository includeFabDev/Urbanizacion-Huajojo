"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api/client";
import LoteImageDisplay from "@/features/lotes/components/LoteImageDisplay";

const PAGE_SIZE = 20;
const SUMMARY_PAGE_SIZE = 100;
const QUICK_MANZANOS = ["M-A", "M-B", "M-C", "M-D"];
const INITIAL_FILTERS = {
  q: "",
  manzano_id: "",
  disponibilidad: "",
  categoria: "",
  area_min: "",
  area_max: "",
  precio_min: "",
  precio_max: "",
  order_by: "manzano",
};

const availabilityLabel = {
  disponible: "Disponible",
  vendido: "Vendido",
  reservado: "Reservado",
  no_habilitado: "No habilitado",
  sin_confirmar: "Sin confirmar",
};

export default function AdminLotes() {
  const [manzanos, setManzanos] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [meta, setMeta] = useState({ page: 1, total: 0, total_pages: 0 });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const load = useCallback(async (search) => {
    setLoading(true);
    setErrorMessage("");
    try {
      const result = await apiRequest(`/api/v1/lotes?${search}`);
      setItems(result.data);
      setMeta(result.meta);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/api/v1/manzanos")
      .then((result) => {
        if (active) setManzanos(result.data);
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      });
    apiRequest("/api/v1/lotes?page=1&page_size=20&order_by=manzano&order=asc")
      .then((result) => {
        if (!active) return;
        setItems(result.data);
        setMeta(result.meta);
      })
      .catch((error) => {
        if (active) setErrorMessage(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    fetchInventorySummary()
      .then((result) => {
        if (active) {
          setInventory(result);
          setInventoryLoaded(true);
        }
      })
      .catch((error) => {
        if (active) {
          setSummaryError(error.message);
          setInventoryLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  function makeQuery(page = 1, sourceFilters = filters) {
    const params = new URLSearchParams({
      page: String(page),
      page_size: String(PAGE_SIZE),
      order_by: sourceFilters.order_by,
      order: "asc",
    });
    for (const key of ["q", "manzano_id", "disponibilidad", "categoria", "area_min", "area_max", "precio_min", "precio_max"]) {
      if (sourceFilters[key]) params.set(key, sourceFilters[key]);
    }
    return params.toString();
  }

  function submitFilters(event) {
    event.preventDefault();
    const next = makeQuery();
    setAppliedFilters(filters);
    setQuery(next);
    load(next);
  }

  function changeFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function selectQuickManzano(code) {
    const manzanoId = code
      ? manzanos.find((item) => item.codigo === code)?.id ?? ""
      : "";
    const nextFilters = { ...appliedFilters, manzano_id: manzanoId };
    const nextQuery = makeQuery(1, nextFilters);
    setFilters((current) => ({ ...current, manzano_id: manzanoId }));
    setAppliedFilters(nextFilters);
    setQuery(nextQuery);
    load(nextQuery);
  }

  const areaFor = (lot) =>
    lot.superficie_verificada_m2 ??
    lot.superficie_estimada_pdf_m2 ??
    lot.superficie_m2;
  const priceFor = (lot) => lot.precio_referencia_total ?? lot.precio_lista;
  const currencyFor = (lot) => lot.moneda_referencia ?? lot.moneda;
  const inventoryTotal = inventory.length;
  const availableCount = inventory.filter((lot) => lot.disponibilidad === "disponible").length;
  const soldOrReservedCount = inventory.filter((lot) =>
    lot.disponibilidad === "vendido" || lot.disponibilidad === "reservado",
  ).length;
  const imageCount = inventory.filter((lot) => Boolean(lot.imagen_path)).length;
  const activeQuickManzano = manzanos.find((item) => item.id === appliedFilters.manzano_id)?.codigo ?? "";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">
            Administración · inventario
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Lotes</h1>
          <p className="mt-2 text-sm text-slate-600">
            {meta.total} registros · la habilitación y la disponibilidad se muestran por separado.
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          href="/panel/lotes/nuevo"
        >
          <span aria-hidden="true" className="text-lg leading-none">+</span>
          Registrar lote
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <InventoryKpi
          color="emerald"
          icon="lots"
          label="Total de lotes"
          value={inventoryLoaded && !summaryError ? inventoryTotal : "—"}
        />
        <InventoryKpi
          color="green"
          icon="available"
          label="Disponibles"
          value={inventoryLoaded && !summaryError ? availableCount : "—"}
        />
        <InventoryKpi
          color="amber"
          icon="reserved"
          label="Vendidos / reservados"
          value={inventoryLoaded && !summaryError ? soldOrReservedCount : "—"}
        />
        <InventoryKpi
          color="blue"
          icon="image"
          label="Con croquis individual"
          value={inventoryLoaded && !summaryError ? imageCount : "—"}
        />
      </div>
      {summaryError ? (
        <p className="form-alert" role="alert">
          No se pudo calcular el resumen completo del inventario: {summaryError}
        </p>
      ) : null}

      <section aria-label="Filtrar por manzano" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Inventario por manzano</h2>
            <p className="mt-1 text-xs text-slate-500">Selecciona un manzano para aplicar el filtro al instante.</p>
          </div>
          <p className="text-xs font-medium text-slate-500">{meta.total} resultados en la consulta</p>
        </div>
        <div aria-label="Manzanos" className="mt-4 flex gap-2 overflow-x-auto pb-1" role="tablist">
          {[{ code: "", label: "Todos" }, ...QUICK_MANZANOS.map((code) => ({ code, label: code }))].map(({ code, label }) => {
            const count = code
              ? inventory.filter((lot) => lot.manzano_codigo === code).length
              : inventoryTotal;
            const selected = (activeQuickManzano || "") === code;
            return (
              <button
                aria-selected={selected}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                  selected
                    ? "bg-emerald-900 text-white shadow-sm"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
                }`}
                key={code || "all"}
                onClick={() => selectQuickManzano(code)}
                role="tab"
                type="button"
              >
                {label}
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${selected ? "bg-white/15 text-white" : "bg-white text-slate-600"}`}>
                  {inventoryLoaded && !summaryError ? count : "—"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <details className="form-card group p-0">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-4 font-semibold text-slate-900 marker:hidden hover:bg-slate-50 sm:px-5">
          <span>
            Filtros avanzados
            <span className="ml-2 text-xs font-normal text-slate-500">búsqueda, disponibilidad, área y precio</span>
          </span>
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-emerald-800 transition group-open:rotate-180">⌄</span>
        </summary>
      <form className="grid min-w-0 gap-4 border-t border-slate-100 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4" onSubmit={submitFilters}>
        <label className="form-label">
          Buscar lote o manzano
          <input className="form-control" onChange={(event) => changeFilter("q", event.target.value)} value={filters.q} />
        </label>
        <label className="form-label">
          Manzano
          <select className="form-control" onChange={(event) => changeFilter("manzano_id", event.target.value)} value={filters.manzano_id}>
            <option value="">Todos</option>
            {manzanos.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}
          </select>
        </label>
        <label className="form-label">
          Disponibilidad
          <select className="form-control" onChange={(event) => changeFilter("disponibilidad", event.target.value)} value={filters.disponibilidad}>
            <option value="">Todas</option>
            {Object.entries(availabilityLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="form-label">
          Categoría
          <select className="form-control" onChange={(event) => changeFilter("categoria", event.target.value)} value={filters.categoria}>
            <option value="">Todas</option>
            <option value="REGULAR">Regular</option>
            <option value="VIS">VIS</option>
          </select>
        </label>
        <FilterField label="Área mínima (m²)" onChange={(value) => changeFilter("area_min", value)} value={filters.area_min} />
        <FilterField label="Área máxima (m²)" onChange={(value) => changeFilter("area_max", value)} value={filters.area_max} />
        <FilterField label="Precio total mínimo" onChange={(value) => changeFilter("precio_min", value)} value={filters.precio_min} />
        <FilterField label="Precio total máximo" onChange={(value) => changeFilter("precio_max", value)} value={filters.precio_max} />
        <label className="form-label">
          Ordenar por
          <select className="form-control" onChange={(event) => changeFilter("order_by", event.target.value)} value={filters.order_by}>
            <option value="manzano">Manzano y número</option>
            <option value="numero">Número</option>
            <option value="area">Superficie</option>
            <option value="precio">Precio total</option>
          </select>
        </label>
        <div className="form-actions sm:col-span-2 lg:col-span-4">
          <button className="btn-primary" type="submit">Aplicar filtros</button>
          <button
            className="btn-secondary"
            onClick={() => {
              setFilters(INITIAL_FILTERS);
              setAppliedFilters(INITIAL_FILTERS);
              const initial = "page=1&page_size=20&order_by=manzano&order=asc";
              setQuery(initial);
              load(initial);
            }}
            type="button"
          >
            Limpiar
          </button>
        </div>
      </form>
      </details>

      {errorMessage ? <p className="form-alert" role="alert">{errorMessage}</p> : null}
      {loading ? <p className="text-slate-600" role="status">Cargando lotes…</p> : null}
      {!loading && !errorMessage && items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          No se encontraron lotes con los filtros seleccionados.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {items.map((lot) => (
          <article className={`overflow-hidden rounded-2xl border border-slate-200 border-l-4 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${statusAccent(lot.disponibilidad)}`} key={lot.id}>
            <div className="grid gap-4 p-4 sm:grid-cols-[9rem_minmax(0,1fr)] sm:p-5">
              <div className="min-w-0 overflow-hidden rounded-xl border border-slate-100 bg-slate-50">
                {lot.imagen_path ? (
                  <LoteImageDisplay
                    alt={`Croquis del lote ${lot.numero}, manzano ${lot.manzano_codigo}`}
                    compact
                    imagePath={lot.imagen_path}
                  />
                ) : (
                  <div className="flex h-44 flex-col items-center justify-center gap-2 px-3 text-center text-slate-500">
                    <svg aria-hidden="true" className="size-8 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
                      <rect height="16" rx="2" width="18" x="3" y="4" />
                      <path d="m3 15 5-5 4 4 3-3 6 6M8 8h.01" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="text-xs font-medium">Sin croquis individual</span>
                    <Link className="text-xs font-bold text-emerald-800 underline underline-offset-2" href={`/panel/lotes/${lot.id}/editar`}>
                      Cargar croquis
                    </Link>
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{lot.manzano_codigo} · {lot.urbanizacion_nombre}</p>
                    <h2 className="mt-1 text-xl font-bold text-slate-950">Lote {lot.numero}</h2>
                    <p className="mt-1 text-sm text-slate-600">{lot.categoria ?? "Categoría sin informar"}</p>
                  </div>
                  <span className={`business-status shrink-0 ${statusClass(lot.disponibilidad)}`}>
                    {availabilityLabel[lot.disponibilidad] ?? "Sin informar"}
                  </span>
                </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Data label="Superficie" value={areaFor(lot) == null ? "Sin informar" : `${areaFor(lot)} m²`} />
              <Data label="Precio total de referencia" value={priceFor(lot) == null ? "Sin informar" : `${currencyFor(lot) ?? "Moneda sin informar"} ${priceFor(lot)}`} />
              <Data label="Precio por m²" value={lot.precio_por_m2 == null ? "Sin informar" : `${currencyFor(lot) ?? "Moneda sin informar"} ${lot.precio_por_m2}`} />
              <Data label="Habilitación comercial" value={lot.habilitado_para_venta == null ? "Sin confirmar" : lot.habilitado_para_venta ? "Habilitado" : "No habilitado"} />
            </dl>
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  <Link className="text-sm font-bold text-emerald-800 underline underline-offset-2 hover:text-emerald-950" href={`/panel/lotes/${lot.id}`}>
                    Ver detalle →
                  </Link>
                  {lot.disponibilidad === "disponible" ? (
                    <Link className="inline-flex min-h-9 items-center rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-900" href="/panel/ventas/nueva">
                      Vender lote
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {!loading && meta.total_pages > 1 ? (
        <div className="flex items-center justify-between">
          <button
            className="btn-secondary min-h-10 px-3 py-2 text-sm"
            disabled={meta.page <= 1}
            onClick={() => load(makeQuery(meta.page - 1, appliedFilters))}
            type="button"
          >Anterior</button>
          <p className="text-sm text-slate-600">Página {meta.page} de {meta.total_pages}</p>
          <button
            className="btn-secondary min-h-10 px-3 py-2 text-sm"
            disabled={meta.page >= meta.total_pages}
            onClick={() => load(makeQuery(meta.page + 1, appliedFilters))}
            type="button"
          >Siguiente</button>
        </div>
      ) : null}
      {query ? <span className="sr-only" aria-live="polite">Filtros aplicados</span> : null}
    </section>
  );
}

async function fetchInventorySummary() {
  const firstParams = new URLSearchParams({
    page: "1",
    page_size: String(SUMMARY_PAGE_SIZE),
    order_by: "manzano",
    order: "asc",
  });
  const first = await apiRequest(`/api/v1/lotes?${firstParams}`);
  const pages = Array.from({ length: Math.max(0, first.meta.total_pages - 1) }, (_, index) => index + 2);
  if (pages.length === 0) return first.data;

  const rest = await Promise.all(pages.map(async (page) => {
    const params = new URLSearchParams(firstParams);
    params.set("page", String(page));
    const result = await apiRequest(`/api/v1/lotes?${params}`);
    return result.data;
  }));
  return first.data.concat(...rest);
}

function InventoryKpi({ color, icon, label, value }) {
  const colors = {
    emerald: "bg-emerald-50 text-emerald-800 ring-emerald-100",
    green: "bg-green-50 text-green-800 ring-green-100",
    amber: "bg-amber-50 text-amber-800 ring-amber-100",
    blue: "bg-sky-50 text-sky-800 ring-sky-100",
  };
  const iconPaths = {
    lots: <><rect height="6" rx="1" width="7" x="4" y="4" /><rect height="6" rx="1" width="7" x="13" y="4" /><rect height="6" rx="1" width="7" x="4" y="13" /><rect height="6" rx="1" width="7" x="13" y="13" /></>,
    available: <path d="m5 12 4 4L19 6" />,
    reserved: <><path d="M3 10.5 12 4l9 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-9Z" /><path d="M9 21v-7h6v7" /></>,
    image: <><rect height="16" rx="2" width="18" x="3" y="4" /><path d="m3 15 5-5 4 4 3-3 6 6" /></>,
  };
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium leading-5 text-slate-600">{label}</p>
        <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl ring-1 ${colors[color]}`}>
          <svg className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
            {iconPaths[icon]}
          </svg>
        </span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-950 tabular-nums">{value}</p>
    </article>
  );
}

function FilterField({ label, onChange, value }) {
  return (
    <label className="form-label">
      {label}
      <input className="form-control" inputMode="decimal" onChange={(event) => onChange(event.target.value)} value={value} />
    </label>
  );
}

function statusClass(status) {
  if (status === "disponible") return "business-status-available";
  if (status === "reservado") return "business-status-reserved";
  if (status === "vendido") return "business-status-sold";
  return "business-status-unknown";
}

function statusAccent(status) {
  if (status === "disponible") return "border-l-emerald-500";
  if (status === "reservado") return "border-l-amber-500";
  if (status === "vendido") return "border-l-slate-500";
  return "border-l-slate-300";
}

function Data({ label, value }) {
  return <div><dt className="text-slate-500">{label}</dt><dd className="mt-0.5 font-medium text-slate-800">{value}</dd></div>;
}
