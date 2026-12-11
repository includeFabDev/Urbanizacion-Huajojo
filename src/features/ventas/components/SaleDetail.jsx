"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ReceiptDownload from "@/features/ventas/components/ReceiptDownload";
import SaleDocuments from "@/features/ventas/components/SaleDocuments";
import { ApiClientError, apiRequest } from "@/lib/api/client";
import { getDefaultPaymentAmount, getSaleInstallmentSummary } from "@/features/ventas/financing";

const paymentMethods = ["Efectivo", "Transferencia", "Depósito bancario", "Cheque", "Otro"];
const today = () => new Date().toISOString().slice(0, 10);

export default function SaleDetail({ saleId }) {
  const [sale, setSale] = useState(null);
  const [saleDocuments, setSaleDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [payment, setPayment] = useState({
    monto: "",
    moneda: "",
    medio_pago: "",
    fecha_pago: today(),
  });
  const [review, setReview] = useState(false);
  const [pendingAttempt, setPendingAttempt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const updateSaleDocuments = useCallback((documents) => setSaleDocuments(documents), []);

  useEffect(() => {
    let active = true;
    apiRequest(`/api/v1/ventas/${saleId}`)
      .then((result) => {
        if (!active) return;
        setSale(result.data);
        setPayment((current) => ({
          ...current,
          moneda: result.data.moneda,
          monto: current.monto || getDefaultPaymentAmount(result.data),
        }));
      })
      .catch((caught) => {
        if (active) setError(caught instanceof ApiClientError ? caught.message : "No se pudo cargar la venta.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.sessionStorage.getItem(storageKey(saleId));
        if (!saved) return;
        const attempt = JSON.parse(saved);
        if (
          typeof attempt.idempotency_key === "string" &&
          typeof attempt.monto === "string" &&
          typeof attempt.medio_pago === "string" &&
          typeof attempt.fecha_pago === "string"
        ) {
          setPendingAttempt(attempt);
          setReview(true);
          setPayment({
            monto: attempt.monto,
            moneda: attempt.moneda,
            medio_pago: attempt.medio_pago,
            fecha_pago: attempt.fecha_pago,
          });
        } else {
          window.sessionStorage.removeItem(storageKey(saleId));
        }
      } catch {
        if (active) setError("No se pudo recuperar el intento de pago guardado en esta pestaña.");
      }
    });
    return () => {
      active = false;
    };
  }, [saleId]);

  async function submitPayment(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setReview(true);
  }

  async function confirmPayment() {
    setSubmitting(true);
    setError("");
    setNotice("");
    let attempt = pendingAttempt;
    if (!attempt) {
      attempt = {
        ...payment,
        idempotency_key: window.crypto.randomUUID(),
      };
      window.sessionStorage.setItem(storageKey(saleId), JSON.stringify(attempt));
      setPendingAttempt(attempt);
    }

    try {
      const result = await apiRequest(`/api/v1/ventas/${saleId}/pagos`, {
        method: "POST",
        body: JSON.stringify(attempt),
      });
      window.sessionStorage.removeItem(storageKey(saleId));
      setPendingAttempt(null);
      setPayment((current) => ({
        ...current,
        monto: getDefaultPaymentAmount(result.data.sale),
        medio_pago: "",
        fecha_pago: today(),
      }));
      setReview(false);
      setNotice(`Pago confirmado. Recibo ${result.data.recibo.numero} disponible.`);
      setSale(result.data.sale);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : "No se confirmó la respuesta. Reintenta con los mismos datos; la operación es idempotente.");
    } finally {
      setSubmitting(false);
    }
  }

  function discardAttempt() {
    const confirmed = window.confirm(
      "Descarta el intento solo después de comprobar el historial de pagos. Si el servidor registró el pago, reintentar el mismo intento es más seguro.",
    );
    if (!confirmed) return;
    window.sessionStorage.removeItem(storageKey(saleId));
    setPendingAttempt(null);
    setReview(false);
    setError("");
    setNotice("");
  }

  if (loading) return <p role="status">Cargando venta y saldo…</p>;
  if (!sale) return <p className="rounded-lg bg-red-50 p-3 text-red-800" role="alert">{error || "No se encontró la venta."}</p>;

  const paidProgress = paymentProgress(sale.total_pagado, sale.precio_final);
  const installmentSummary = getSaleInstallmentSummary(sale);
  const privateDocumentApproved = saleDocuments.some(
    (document) => document.tipo === "documento_privado" && document.estado === "aprobado",
  );
  const balancePaid = sale.saldo_pendiente === "0.00" && sale.estado === "totalmente_pagada";
  const minutaRegistered = saleDocuments.some((document) => document.tipo === "minuta");
  const steps = [
    { label: "Venta creada", complete: true },
    { label: "Documento privado aprobado", complete: privateDocumentApproved },
    { label: "Saldo en 0.00", complete: balancePaid },
    { label: "Minuta emitida", complete: minutaRegistered },
  ];
  const firstPendingStep = steps.findIndex((step) => !step.complete);
  const currentStep = firstPendingStep === -1 ? steps.length - 1 : firstPendingStep;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <nav aria-label="Ruta de navegación" className="flex flex-wrap items-center gap-2 text-sm">
        <Link className="font-semibold text-emerald-800 hover:text-emerald-950" href="/panel/ventas">← Volver a ventas</Link>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="font-medium text-slate-600">
          Manzano {sale.lote.manzano.codigo || sale.lote.manzano.numero}, Lote {sale.lote.numero}
        </span>
      </nav>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-800">Administración · seguimiento comercial</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Venta {sale.id.slice(0, 8)}</h1>
          <p className="mt-2 break-words text-slate-600">{sale.cliente.nombre}</p>
        </div>
        <span className={`business-status ${
          sale.estado === "cancelada"
            ? "border-red-200 bg-red-50 text-red-800"
            : sale.estado === "totalmente_pagada"
              ? "border-sky-200 bg-sky-50 text-sky-800"
              : "business-status-available"
        }`}>
          {sale.estado === "totalmente_pagada" ? "Completada" : sale.estado === "cancelada" ? "Cancelada" : "Vigente"}
        </span>
      </header>

      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {notice ? <p className="form-alert" role="status">{notice}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Precio final" value={`${sale.precio_final} ${sale.moneda}`} />
        <Metric label="Total pagado" value={`${sale.total_pagado} ${sale.moneda}`} />
        <Metric label="Saldo pendiente" value={`${sale.saldo_pendiente} ${sale.moneda}`} emphasis />
        <Metric label="Fecha / modalidad" value={`${new Date(sale.fecha_venta).toLocaleDateString()} · ${sale.tipo}`} />
      </div>
      {installmentSummary ? (
        <section aria-label="Acuerdo de financiamiento" className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Plan de financiamiento</p>
              <h2 className="mt-1 text-lg font-bold text-slate-950">Acuerdo de cuotas fijas</h2>
            </div>
            <p className="text-xs text-slate-600">
              Saldo financiado inicial: {installmentSummary.saldoFinanciar} {sale.moneda}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Cuota inicial" value={`${installmentSummary.cuotaInicial} ${sale.moneda}`} />
            <Metric
              label="Plazo acordado"
              value={`${installmentSummary.plazoAnios} ${installmentSummary.plazoAnios === 1 ? "año" : "años"}`}
            />
            <Metric
              label="Cuotas pagadas"
              value={`${installmentSummary.cuotasPagadas} / ${installmentSummary.totalCuotas}`}
            />
            <Metric
              emphasis
              label="Cuota mensual acordada"
              value={`${installmentSummary.montoCuotaMensual} ${sale.moneda}`}
            />
          </div>
        </section>
      ) : null}
      <section aria-label="Progreso de pago" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Avance de pago</p>
            <h2 className="mt-1 text-lg font-bold text-slate-950">
              {sale.total_pagado} <span className="font-medium text-slate-500">de</span> {sale.precio_final} {sale.moneda}
            </h2>
          </div>
          <span className="text-2xl font-bold text-emerald-800 tabular-nums">{paidProgress}%</span>
        </div>
        <div
          aria-label={`${paidProgress}% del precio final pagado`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={paidProgress}
          className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-green-400 transition-[width] duration-500" style={{ width: `${paidProgress}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Progreso calculado sobre el precio final de la venta.</p>
      </section>

      <section aria-label="Etapas de la venta" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-800">Ciclo comercial</p>
          <h2 className="mt-1 text-lg font-bold text-slate-950">Estado de formalización</h2>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => (
            <li
              aria-current={index === currentStep ? "step" : undefined}
              className={`flex min-h-20 items-start gap-3 rounded-xl border p-3 ${
                step.complete
                  ? "border-emerald-200 bg-emerald-50"
                  : index === currentStep
                    ? "border-amber-200 bg-amber-50"
                    : "border-slate-200 bg-slate-50"
              }`}
              key={step.label}
            >
              <span className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                step.complete ? "bg-emerald-700 text-white" : index === currentStep ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-600"
              }`}>
                {step.complete ? "✓" : index + 1}
              </span>
              <span className={`pt-1 text-sm font-semibold leading-5 ${step.complete ? "text-emerald-950" : "text-slate-700"}`}>
                {step.label}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <p className="rounded-xl border border-border-subtle bg-white p-4 text-sm leading-6 text-slate-700">
        Forma de pago pactada: {sale.forma_pago}. El saldo descuenta únicamente pagos válidos recibidos en la moneda de la venta.
      </p>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-slate-900">Historial de pagos</h2>
        {sale.pagos.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-5 text-slate-600">Esta venta aún no tiene pagos registrados.</p>
        ) : (
          <>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white lg:block">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Recibo</th><th className="px-4 py-3">Importe</th><th className="px-4 py-3">Medio</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3">Documento</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sale.pagos.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">{new Date(item.fecha_pago).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono">{item.numero_recibo}</span>
                      {item.concepto ? <p className="mt-0.5 text-xs text-slate-500">{item.concepto}</p> : null}
                    </td>
                    <td className="px-4 py-3">{item.monto} {item.moneda}</td>
                    <td className="px-4 py-3">{item.medio_pago}</td>
                    <td className="px-4 py-3">{item.estado === "valido" ? "Válido" : "Anulado"}</td>
                    <td className="px-4 py-3"><ReceiptDownload paymentId={item.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 lg:hidden">
            {sale.pagos.map((item) => (
              <article className="min-w-0 rounded-xl border border-border-subtle bg-white p-4" key={item.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs text-text-secondary">Recibo</p>
                    <p className="break-all font-mono text-sm font-semibold">{item.numero_recibo}</p>
                  </div>
                  <span className={`business-status ${item.estado === "valido" ? "business-status-available" : "business-status-sold"}`}>
                    {item.estado === "valido" ? "Válido" : "Anulado"}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <Data label="Fecha" value={new Date(item.fecha_pago).toLocaleDateString()} />
                  <Data label="Importe" value={`${item.monto} ${item.moneda}`} />
                  <Data label="Medio de pago" value={item.medio_pago} />
                  {item.concepto ? <Data label="Concepto" value={item.concepto} /> : null}
                </dl>
                <div className="mt-3">
                  <ReceiptDownload paymentId={item.id} />
                </div>
              </article>
            ))}
          </div>
          </>
        )}
      </section>

      <SaleDocuments onDocumentsChange={updateSaleDocuments} sale={sale} />

      {sale.saldo_pendiente !== "0.00" ? (
        <section className="form-card form-stack">
          <div className="flex items-start gap-3">
            <SectionIcon kind="payment" />
            <div>
              <h2 className="text-xl font-semibold text-slate-950">Registrar pago recibido</h2>
              <p className="mt-1 text-sm text-slate-600">Al confirmar, declaras que recibiste el dinero. El recibo queda vinculado al pago.</p>
            </div>
          </div>
          <div className="grid gap-3 rounded-xl border border-brand/20 bg-brand-soft/50 p-4 sm:grid-cols-2">
            <p className="text-sm font-semibold text-slate-700">Saldo pendiente</p>
            <p className="text-xl font-bold text-brand sm:text-right">{sale.saldo_pendiente} {sale.moneda}</p>
          </div>
          <form className="form-section grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={submitPayment}>
            <label className="form-label">
              Importe a recibir ({sale.moneda}) <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
              <input
                className="form-control"
                aria-describedby="payment-amount-help"
                disabled={Boolean(pendingAttempt) || submitting}
                id="payment-amount"
                inputMode="decimal"
                onChange={(event) => setPayment((current) => ({ ...current, monto: event.target.value }))}
                required
                value={payment.monto}
              />
              <span className="field-help" id="payment-amount-help">
                {installmentSummary
                  ? `Cuota mensual acordada: ${installmentSummary.montoCuotaMensual} ${sale.moneda}. Puedes mantenerla o registrar un adelanto mayor sin superar el saldo pendiente.`
                  : "El importe no puede superar el saldo pendiente."}
              </span>
            </label>
            <label className="form-label">
              Fecha de recepción <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
              <input
                className="form-control"
                disabled={Boolean(pendingAttempt) || submitting}
                id="payment-date"
                onChange={(event) => setPayment((current) => ({ ...current, fecha_pago: event.target.value }))}
                required
                type="date"
                value={payment.fecha_pago}
              />
            </label>
            <label className="form-label">
              Medio de pago <span className="required-mark" aria-hidden="true">*</span><span className="sr-only"> obligatorio</span>
              <select
                className="form-control"
                disabled={Boolean(pendingAttempt) || submitting}
                id="payment-method"
                onChange={(event) => setPayment((current) => ({ ...current, medio_pago: event.target.value }))}
                required
                value={payment.medio_pago}
              >
                <option value="">Selecciona un medio</option>
                {paymentMethods.map((method) => <option key={method} value={method}>{method}</option>)}
              </select>
            </label>
            {review ? (
              <div className="form-alert space-y-3 sm:col-span-2 lg:col-span-3" data-tone="info">
                <h3 className="font-semibold text-emerald-950">{pendingAttempt ? "Reintenta el mismo envío de forma segura" : "Confirma la recepción del pago"}</h3>
                <p className="text-sm text-slate-700">
                  {pendingAttempt?.monto ?? payment.monto} {sale.moneda} · {pendingAttempt?.medio_pago ?? payment.medio_pago} · {pendingAttempt?.fecha_pago ?? payment.fecha_pago}
                </p>
                <div className="form-actions">
                  <button className="btn-primary" disabled={submitting} onClick={confirmPayment} type="button">
                    {submitting ? "Registrando pago…" : pendingAttempt ? "Reintentar pago con la misma clave" : "Confirmar pago recibido"}
                  </button>
                  {pendingAttempt ? (
                    <button className="btn-danger" disabled={submitting} onClick={discardAttempt} type="button">
                      Descartar intento…
                    </button>
                  ) : (
                    <button className="btn-secondary" disabled={submitting} onClick={() => setReview(false)} type="button">Volver</button>
                  )}
                </div>
              </div>
            ) : (
              <button className="btn-primary sm:col-span-2 sm:justify-self-start lg:col-span-3" type="submit">
                Revisar pago
              </button>
            )}
          </form>
        </section>
      ) : (
        <p className="form-alert" role="status">La venta está totalmente pagada. Sigue bloqueando el lote.</p>
      )}
    </section>
  );
}

function Metric({ label, value, emphasis = false }) {
  return (
    <div className={`rounded-2xl border p-4 ${emphasis ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white shadow-sm"}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 break-words text-lg font-bold text-slate-950 tabular-nums">{value}</p>
    </div>
  );
}

function paymentProgress(paid, price) {
  const numericPrice = Number(price);
  const numericPaid = Number(paid);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0 || !Number.isFinite(numericPaid)) return 0;
  return Math.round(Math.min(100, Math.max(0, (numericPaid / numericPrice) * 100)));
}

function SectionIcon({ kind }) {
  const icon = kind === "payment"
    ? <><circle cx="12" cy="12" r="9" /><path d="M15.5 9.5c-.5-.8-1.4-1.2-2.7-1.2-1.5 0-2.5.7-2.5 1.8 0 2.8 5.5 1 5.5 4 0 1.2-1.1 2-2.7 2-1.3 0-2.4-.5-3.1-1.4M12 6.5v11" /></>
    : <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7m-7 4h7" /></>;
  return (
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
      <svg className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
        {icon}
      </svg>
    </span>
  );
}

function Data({ label, value }) {
  return <div className="min-w-0"><dt className="text-xs text-text-secondary">{label}</dt><dd className="mt-1 break-words font-medium text-slate-800">{value}</dd></div>;
}

function storageKey(id) {
  return `huajojo:pending-payment:${id}`;
}
