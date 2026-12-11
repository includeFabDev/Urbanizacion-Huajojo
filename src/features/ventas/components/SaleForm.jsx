"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiRequest } from "@/lib/api/client";
import {
  calculateFinancingPlan,
  FINANCING_YEAR_PRESETS,
  MAX_FINANCING_YEARS,
  MIN_FINANCING_YEARS,
  parseMoneyToCents,
} from "@/features/ventas/financing";

const today = () => new Date().toISOString().slice(0, 10);

export default function SaleForm() {
  const router = useRouter();
  const [lots, setLots] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [registerCustomer, setRegisterCustomer] = useState(false);
  const [customer, setCustomer] = useState({
    nombre: "",
    identificacion: "",
    telefono: "",
    email: "",
    direccion: "",
  });
  const [sale, setSale] = useState({
    lote_id: "",
    tipo: "contado",
    precio_final: "",
    moneda: "USD",
    forma_pago: "",
    fecha_venta: today(),
    cuota_inicial: "0",
    plazo_anios: "5",
  });
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiRequest("/api/v1/lotes?disponibilidad=disponible&page=1&page_size=100"),
      apiRequest("/api/v1/clientes?limit=25"),
    ])
      .then(([lotResult, customerResult]) => {
        setLots(lotResult.data);
        setCustomers(customerResult.data);
      })
      .catch((caught) => {
        setError(caught instanceof ApiClientError ? caught.message : "No se pudieron cargar los datos.");
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedLot = useMemo(
    () => lots.find((lot) => lot.id === sale.lote_id),
    [lots, sale.lote_id],
  );
  const financingPlan = useMemo(
    () => (sale.tipo === "cuotas" ? calculateFinancingPlan(sale) : null),
    [sale],
  );
  const financingError = useMemo(() => {
    if (sale.tipo !== "cuotas" || financingPlan) return "";
    const priceCents = parseMoneyToCents(sale.precio_final);
    if (priceCents == null || priceCents <= 0) {
      return "Ingresa un precio final válido para calcular el plan de cuotas.";
    }
    const rawInitial = sale.cuota_inicial.trim() || "0";
    const initialCents = parseMoneyToCents(rawInitial);
    if (initialCents == null || initialCents < 0 || initialCents >= priceCents) {
      return "La cuota inicial debe ser mayor o igual a 0 y menor que el precio final.";
    }
    const parsedYears = Number(sale.plazo_anios.trim());
    if (!Number.isInteger(parsedYears) || parsedYears < MIN_FINANCING_YEARS || parsedYears > MAX_FINANCING_YEARS) {
      return `Ingresa un plazo entero entre ${MIN_FINANCING_YEARS} y ${MAX_FINANCING_YEARS} años.`;
    }
    return "El saldo a financiar dividido entre las cuotas debe ser mayor a cero.";
  }, [financingPlan, sale]);

  async function searchCustomers(event) {
    event.preventDefault();
    setError("");
    try {
      const params = new URLSearchParams({ limit: "25" });
      if (customerQuery.trim()) params.set("q", customerQuery.trim());
      const result = await apiRequest(`/api/v1/clientes?${params}`);
      setCustomers(result.data);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "No se pudo buscar clientes.");
    }
  }

  function updateSale(field, value) {
    setSale((current) => ({ ...current, [field]: value }));
  }

  function updateCustomer(field, value) {
    setCustomer((current) => ({ ...current, [field]: value }));
  }

  function reviewSale(event) {
    event.preventDefault();
    if (sale.tipo === "cuotas" && !financingPlan) {
      setError(financingError || "Revisa los datos del plan de financiamiento.");
      return;
    }
    setError("");
    setReview(true);
  }

  async function confirmSale() {
    setPending(true);
    setError("");
    try {
      const payload = {
        lote_id: sale.lote_id,
        tipo: sale.tipo,
        precio_final: sale.precio_final.trim(),
        moneda: sale.moneda,
        forma_pago: sale.forma_pago,
        fecha_venta: sale.fecha_venta,
        ...(sale.tipo === "cuotas"
          ? {
              cuota_inicial: sale.cuota_inicial.trim() || "0",
              plazo_anios: Number(sale.plazo_anios),
            }
          : {}),
        ...(registerCustomer ? { cliente: customer } : { cliente_id: selectedCustomer?.id }),
      };
      const result = await apiRequest("/api/v1/ventas", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      router.push(`/panel/ventas/${result.data.id}`);
    } catch (caught) {
      setReview(false);
      setError(caught instanceof ApiClientError ? caught.message : "No se pudo registrar la venta.");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <p role="status">Cargando lotes y clientes…</p>;

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <Link className="text-sm font-semibold text-brand hover:text-brand-hover" href="/panel/ventas">← Volver a ventas</Link>
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">UH-7 · Nueva operación</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">Registrar venta</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Para ventas a cuotas con cuota inicial mayor a cero se registra automáticamente ese primer pago con su recibo; los pagos posteriores se registran al confirmarse.
        </p>
      </header>

      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {lots.length === 0 ? (
        <p className="form-alert" data-tone="warning">
          No hay lotes habilitados y disponibles para vender. No se modificarán lotes con habilitación desconocida.
        </p>
      ) : null}

      <form className="form-card form-stack" onSubmit={reviewSale}>
        <section className="form-section">
          <h2 className="form-section-title">Lote</h2>
          <label className="form-label">
          Lote disponible <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
          <select
            className="form-control"
            id="sale-lot"
            onChange={(event) => {
              const lot = lots.find((item) => item.id === event.target.value);
              updateSale("lote_id", event.target.value);
              if (lot?.moneda_referencia) updateSale("moneda", lot.moneda_referencia);
              if (!sale.precio_final && lot?.precio_referencia_total) {
                updateSale("precio_final", lot.precio_referencia_total);
              }
            }}
            required
            value={sale.lote_id}
          >
            <option value="">Selecciona un lote habilitado</option>
            {lots.map((lot) => (
              <option key={lot.id} value={lot.id}>
                Manzano {lot.manzano_codigo || lot.manzano_numero} · Lote {lot.numero}
              </option>
            ))}
          </select>
          </label>
        </section>

        <fieldset className="form-section">
          <legend className="form-section-title">Cliente</legend>
          <div className="flex flex-wrap gap-2">
            <button
              aria-pressed={!registerCustomer}
              className={!registerCustomer ? "btn-primary" : "btn-secondary"}
              onClick={() => setRegisterCustomer(false)}
              type="button"
            >
              Seleccionar cliente
            </button>
            <button
              aria-pressed={registerCustomer}
              className={registerCustomer ? "btn-primary" : "btn-secondary"}
              onClick={() => {
                setRegisterCustomer(true);
                setSelectedCustomer(null);
              }}
              type="button"
            >
              Registrar cliente nuevo
            </button>
          </div>
          {!registerCustomer ? (
            <div className="space-y-3">
              <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <label className="form-label">
                  Buscar cliente
                <input
                  className="form-control"
                  id="customer-search"
                  onChange={(event) => setCustomerQuery(event.target.value)}
                  placeholder="Nombre, identificación, teléfono o correo"
                  value={customerQuery}
                />
                </label>
                <button className="btn-secondary" onClick={searchCustomers} type="button">Buscar</button>
              </div>
              {customers.length === 0 ? <p className="text-sm text-slate-600">No se encontraron clientes.</p> : null}
              <div className="grid gap-2 sm:grid-cols-2">
                {customers.map((item) => (
                  <button
                    aria-pressed={selectedCustomer?.id === item.id}
                    className={`min-w-0 rounded-lg border p-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${selectedCustomer?.id === item.id ? "border-brand bg-brand-soft" : "border-border-subtle bg-white hover:bg-slate-50"}`}
                    key={item.id}
                    onClick={() => setSelectedCustomer(item)}
                    type="button"
                  >
                    <span className="block font-semibold">{item.nombre}</span>
                    <span className="break-words text-slate-600">{item.identificacion || item.telefono || item.email || "Sin dato de contacto"}</span>
                  </button>
                ))}
              </div>
              {!selectedCustomer ? <p className="form-alert" data-tone="warning">Selecciona un cliente.</p> : null}
            </div>
          ) : (
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <TextField id="customer-name" label="Nombre completo" required value={customer.nombre} onChange={(value) => updateCustomer("nombre", value)} />
              <TextField id="customer-identification" label="Identificación (opcional)" value={customer.identificacion} onChange={(value) => updateCustomer("identificacion", value)} />
              <TextField id="customer-phone" label="Teléfono (opcional)" value={customer.telefono} onChange={(value) => updateCustomer("telefono", value)} />
              <TextField id="customer-email" label="Correo (opcional)" type="email" value={customer.email} onChange={(value) => updateCustomer("email", value)} />
              <TextField id="customer-address" label="Dirección (opcional)" value={customer.direccion} onChange={(value) => updateCustomer("direccion", value)} />
            </div>
          )}
        </fieldset>

          <section className="form-section">
            <h2 className="form-section-title">Condiciones de venta</h2>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <label className="form-label">
            Modalidad pactada
              <select className="form-control" id="sale-type" onChange={(event) => updateSale("tipo", event.target.value)} value={sale.tipo}>
              <option value="contado">Contado</option>
              <option value="cuotas">A cuotas</option>
            </select>
          </label>
          <TextField id="sale-date" label="Fecha de venta" required type="date" value={sale.fecha_venta} onChange={(value) => updateSale("fecha_venta", value)} />
          <TextField id="sale-price" label="Precio final pactado" required inputMode="decimal" value={sale.precio_final} onChange={(value) => updateSale("precio_final", value)} />
          <label className="form-label">
            Moneda pactada
            <select className="form-control" id="sale-currency" onChange={(event) => updateSale("moneda", event.target.value)} value={sale.moneda}>
              <option value="USD">USD</option>
              <option value="BOB">BOB</option>
            </select>
          </label>
          <TextField id="sale-method" label="Forma de pago / acuerdo" required value={sale.forma_pago} onChange={(value) => updateSale("forma_pago", value)} />
          </div>
        </section>
        {sale.tipo === "cuotas" ? (
          <section className="form-section space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
            <div>
              <h2 className="form-section-title">Plan de financiamiento fijo</h2>
              <p className="mt-1 text-xs text-slate-600">
                Calcula cuotas mensuales iguales dividiendo el saldo financiado entre la cantidad total de meses ({sale.moneda}).
              </p>
            </div>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <label className="form-label" htmlFor="sale-initial-payment">
                Cuota inicial ({sale.moneda}) <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
                <input
                  className="form-control"
                  aria-describedby="sale-initial-help"
                  id="sale-initial-payment"
                  inputMode="decimal"
                  onChange={(event) => updateSale("cuota_inicial", event.target.value)}
                  required
                  value={sale.cuota_inicial}
                />
                <span className="field-help" id="sale-initial-help">
                  Ingresa 0 si no hay pago inicial; si es mayor a 0 se registrará su recibo al confirmar.
                </span>
              </label>
              <label className="form-label" htmlFor="sale-term-years">
                Plazo (en años) <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
                <input
                  className="form-control"
                  aria-describedby="sale-term-help"
                  id="sale-term-years"
                  max={MAX_FINANCING_YEARS}
                  min={MIN_FINANCING_YEARS}
                  onChange={(event) => updateSale("plazo_anios", event.target.value)}
                  required
                  step="1"
                  type="number"
                  value={sale.plazo_anios}
                />
                <span className="field-help" id="sale-term-help">
                  Elige una opción rápida o ingresa cualquier entero de 1 a {MAX_FINANCING_YEARS} años:
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {FINANCING_YEAR_PRESETS.map((years) => {
                    const active = Number(sale.plazo_anios) === years;
                    return (
                      <button
                        aria-pressed={active}
                        className={`min-h-8 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "border-brand bg-brand text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:border-brand/50"
                        }`}
                        key={years}
                        onClick={() => updateSale("plazo_anios", String(years))}
                        type="button"
                      >
                        {years} {years === 1 ? "año" : "años"}
                      </button>
                    );
                  })}
                </div>
              </label>
            </div>

            {financingPlan ? (
              <div
                aria-label="Resumen del plan de financiamiento"
                className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm"
                role="region"
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Saldo a financiar</p>
                    <p className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                      {financingPlan.saldo_financiar} {sale.moneda}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total de meses</p>
                    <p className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                      {financingPlan.total_cuotas} cuotas ({financingPlan.plazo_anios} {financingPlan.plazo_anios === 1 ? "año" : "años"})
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-2.5 sm:p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Cuota mensual fija calculada</p>
                    <p className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">
                      {financingPlan.monto_cuota_mensual} {sale.moneda}
                    </p>
                  </div>
                </div>
                {financingPlan.ajuste_ultima_cuota ? (
                  <p className="mt-3 text-xs text-slate-600">
                    Por redondeo a dos decimales, la última cuota ({financingPlan.total_cuotas}/{financingPlan.total_cuotas}) tendrá ajuste de centavos a{" "}
                    <strong className="font-semibold text-slate-900">
                      {financingPlan.ultima_cuota_estimada} {sale.moneda}
                    </strong>.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="form-alert" data-tone="warning">
                {financingError}
              </p>
            )}
          </section>
        ) : null}

        {!review ? (
          <button
            className="btn-primary sm:justify-self-start"
            disabled={!lots.length || (!registerCustomer && !selectedCustomer) || (sale.tipo === "cuotas" && !financingPlan)}
            type="submit"
          >
            Revisar venta
          </button>
        ) : (
          <div className="form-alert space-y-4 sm:p-5" data-tone="info">
            <h2 className="font-semibold text-emerald-950">Confirma los datos de la venta</h2>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <Summary label="Lote" value={selectedLot ? `${selectedLot.manzano_codigo || selectedLot.manzano_numero} · ${selectedLot.numero}` : ""} />
              <Summary label="Cliente" value={registerCustomer ? customer.nombre : selectedCustomer?.nombre} />
              <Summary label="Precio final" value={`${sale.precio_final} ${sale.moneda}`} />
              <Summary label="Modalidad" value={sale.tipo === "cuotas" ? "A cuotas" : "Contado"} />
              <Summary label="Forma de pago" value={sale.forma_pago} />
              <Summary label="Fecha" value={sale.fecha_venta} />
              {sale.tipo === "cuotas" && financingPlan ? (
                <>
                  <Summary label="Cuota inicial" value={`${financingPlan.cuota_inicial} ${sale.moneda}`} />
                  <Summary label="Plazo" value={`${financingPlan.plazo_anios} ${financingPlan.plazo_anios === 1 ? "año" : "años"} (${financingPlan.total_cuotas} cuotas)`} />
                  <Summary label="Saldo a financiar" value={`${financingPlan.saldo_financiar} ${sale.moneda}`} />
                  <Summary label="Cuota mensual fija" value={`${financingPlan.monto_cuota_mensual} ${sale.moneda}`} />
                </>
              ) : null}
            </dl>
            <p className="text-sm text-slate-700">
              {sale.tipo === "cuotas" && parseMoneyToCents(financingPlan?.cuota_inicial) > 0
                ? `Se registrará automáticamente el pago inicial de ${financingPlan.cuota_inicial} ${sale.moneda} (concepto «Cuota inicial») con su recibo.`
                : "No se registrará ningún pago ni recibo con esta operación."}
            </p>
            <div className="form-actions">
              <button className="btn-primary" disabled={pending} onClick={confirmSale} type="button">
                {pending ? "Registrando…" : "Confirmar y registrar venta"}
              </button>
              <button className="btn-secondary" disabled={pending} onClick={() => setReview(false)} type="button">
                Volver a editar
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}

function TextField({ id, label, value, onChange, required = false, type = "text", inputMode }) {
  return (
    <label className="form-label" htmlFor={id}>
      {label} {required ? <><span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span></> : null}
      <input
        className="form-control"
        id={id}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}

function Summary({ label, value }) {
  return <div><dt className="text-slate-600">{label}</dt><dd className="font-medium">{value || "—"}</dd></div>;
}
