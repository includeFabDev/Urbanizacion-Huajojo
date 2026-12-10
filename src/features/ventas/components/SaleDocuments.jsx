"use client";

import { jsPDF } from "jspdf";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  canReplaceSaleDocument,
  canReviewSaleDocument,
  getMinutaRequirements,
} from "@/features/ventas/document-rules";
import {
  getPrivateSaleContractDefaults,
} from "@/features/ventas/pdf/privateSaleContract";
import { generatePrivateSaleContractPdf } from "@/features/ventas/pdf/privateSaleContractPdf";
import { ApiClientError, apiRequest } from "@/lib/api/client";

const documentTypes = [
  { value: "documento_privado", title: "Documento Privado de Compraventa" },
  { value: "minuta", title: "Minuta de Compraventa" },
];
const cardinalSides = [
  { key: "norte", label: "Norte" },
  { key: "sur", label: "Sur" },
  { key: "este", label: "Este" },
  { key: "oeste", label: "Oeste" },
];

export default function SaleDocuments({ sale, onDocumentsChange }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [observations, setObservations] = useState("");
  const [signedUrls, setSignedUrls] = useState({});
  const [contractDraft, setContractDraft] = useState(null);
  const [savedUrbanizationLegal, setSavedUrbanizationLegal] = useState(null);
  const requirements = useMemo(
    () => getMinutaRequirements(sale, documents),
    [sale, documents],
  );
  const endpoint = `/api/v1/ventas/${sale.id}/documentos`;

  useEffect(() => {
    onDocumentsChange?.(documents);
  }, [documents, onDocumentsChange]);

  const refreshDocuments = useCallback(async () => {
    const result = await apiRequest(endpoint);
    setDocuments(result.data);
  }, [endpoint]);

  useEffect(() => {
    let active = true;
    apiRequest(endpoint)
      .then((result) => {
        if (active) setDocuments(result.data);
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught, "No se pudieron cargar los documentos."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [endpoint]);

  const documentsByType = useMemo(() => {
    const grouped = {};
    for (const document of documents) {
      if (!grouped[document.tipo]) grouped[document.tipo] = document;
    }
    return grouped;
  }, [documents]);

  async function uploadDocument(event, tipo) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.archivo.files?.[0];
    if (!file) {
      setError("Selecciona un archivo PDF antes de subirlo.");
      return;
    }

    setBusy(`upload:${tipo}`);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.set("tipo", tipo);
      body.set("archivo", file);
      const result = await apiRequest(endpoint, { method: "POST", body });
      form.reset();
      setSignedUrls({});
      await refreshDocuments();
      setNotice(result.data.cleanup_warning || "Documento cargado y enviado a revisión.");
    } catch (caught) {
      setError(errorMessage(caught, "No se pudo cargar el documento."));
    } finally {
      setBusy("");
    }
  }

  async function reviewDocument(documentId, estado) {
    if (estado === "observado" && !observations.trim()) {
      setError("Escribe las observaciones antes de devolver el documento.");
      return;
    }
    setBusy(`review:${documentId}`);
    setError("");
    setNotice("");
    try {
      await apiRequest(`${endpoint}/${documentId}`, {
        method: "PATCH",
        body: JSON.stringify({
          estado,
          ...(estado === "observado" ? { observaciones } : {}),
        }),
      });
      setObservations("");
      setSignedUrls({});
      await refreshDocuments();
      setNotice(estado === "aprobado" ? "Documento aprobado." : "Documento observado.");
    } catch (caught) {
      setError(errorMessage(caught, "No se pudo actualizar la revisión."));
    } finally {
      setBusy("");
    }
  }

  async function requestSignedUrl(document) {
    setBusy(`url:${document.id}`);
    setError("");
    try {
      const result = await apiRequest(`${endpoint}/${document.id}/url`);
      setSignedUrls((current) => ({
        ...current,
        [document.id]: {
          url: result.data.url,
          expiresAt: Date.now() + result.data.expires_in * 1000,
          name: result.data.nombre_archivo,
        },
      }));
    } catch (caught) {
      setError(errorMessage(caught, "No se pudo generar el enlace temporal."));
    } finally {
      setBusy("");
    }
  }

  function downloadTemplate() {
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const title = "MINUTA DE COMPRAVENTA";
    let y = 18;

    pdf.setTextColor(22, 101, 52);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.text("URBANIZACIÓN GUAJOJÓ", 105, y, { align: "center" });
    y += 9;
    pdf.setTextColor(25, 25, 25);
    pdf.setFontSize(13);
    pdf.text(title, 105, y, { align: "center" });
    y += 10;

    const location = [sale.lote.urbanizacion, sale.lote.urbanizacion_ubicacion]
      .filter(Boolean)
      .join(" · ") || "Ubicación no registrada";
    y = addPdfField(pdf, "Urbanización / ubicación", location, y);
    y = addPdfField(pdf, "Venta", sale.id, y);
    y = addPdfField(pdf, "Fecha de venta", new Date(sale.fecha_venta).toLocaleDateString(), y);
    y = addPdfField(pdf, "Cliente", sale.cliente.nombre, y);
    if (sale.cliente.identificacion) {
      y = addPdfField(pdf, "Identificación del cliente", sale.cliente.identificacion, y);
    }
    y = addPdfField(
      pdf,
      "Lote / manzano",
      `${sale.lote.numero} / ${sale.lote.manzano.codigo || sale.lote.manzano.numero}`,
      y,
    );
    y = addPdfField(pdf, "Superficie registrada", `${sale.lote.superficie_m2 ?? "No disponible"} m²`, y);
    y = addPdfField(pdf, "Precio final", `${sale.precio_final} ${sale.moneda}`, y);
    y = addPdfField(pdf, "Modalidad", sale.tipo, y);
    y = addPdfField(pdf, "Forma de pago pactada", sale.forma_pago, y);

    y += 2;
    y = addPdfField(pdf, "Estado de la venta", sale.estado, y);
    y = addPdfField(pdf, "Total pagado", `${sale.total_pagado} ${sale.moneda}`, y);
    y = addPdfField(pdf, "Saldo pendiente", `${sale.saldo_pendiente} ${sale.moneda}`, y);
    const validPayments = sale.pagos.filter((payment) => payment.estado === "valido");
    y += 2;
    y = addPdfField(pdf, "Pagos válidos registrados", String(validPayments.length), y);
    for (const payment of validPayments) {
      y = addPdfField(
        pdf,
        new Date(payment.fecha_pago).toLocaleDateString(),
        `${payment.monto} ${payment.moneda} · ${payment.medio_pago}`,
        y,
      );
    }

    y += 7;
    y = addPdfField(pdf, "Vendedor", "____________________________________________", y);
    y = addPdfField(pdf, "Comprador", "____________________________________________", y);
    y += 12;
    pdf.setFontSize(9);
    pdf.setTextColor(90, 90, 90);
    pdf.text("Plantilla generada con los datos registrados de la venta. Revisar antes de firmar.", 20, y);
    pdf.save(`Minuta-Venta-${sale.id.slice(0, 8)}.pdf`);
  }

  function openPrivateContractForm() {
    const legal = savedUrbanizationLegal || sale.urbanizacion || sale.lote.urbanizacion_datos;
    const saleWithLegalData = {
      ...sale,
      urbanizacion: legal,
      lote: { ...sale.lote, urbanizacion_datos: legal },
    };
    setContractDraft(getPrivateSaleContractDefaults(saleWithLegalData));
    setError("");
    setNotice("");
  }

  async function saveSellerData() {
    setBusy("seller-data");
    setError("");
    setNotice("");
    try {
      const result = await apiRequest("/api/v1/urbanizacion/datos-legales", {
        method: "PATCH",
        body: JSON.stringify({
          propietario_nombre: contractDraft.propietario_nombre,
          propietario_ci: contractDraft.propietario_ci,
        }),
      });
      setSavedUrbanizationLegal((current) => ({
        ...(sale.urbanizacion || sale.lote.urbanizacion_datos || {}),
        ...current,
        ...result.data,
      }));
      setContractDraft((current) => ({
        ...current,
        propietario_nombre: result.data.propietario_nombre,
        propietario_ci: result.data.propietario_ci,
      }));
      setNotice("Datos del vendedor/a guardados para futuros contratos.");
    } catch (caught) {
      setError(errorMessage(caught, "No se pudieron guardar los datos del vendedor/a."));
    } finally {
      setBusy("");
    }
  }

  function updateContractField(field, value) {
    setContractDraft((current) => ({ ...current, [field]: value }));
  }

  function updateBoundaryField(direction, field, value) {
    setContractDraft((current) => ({
      ...current,
      colindancias: {
        ...current.colindancias,
        [direction]: {
          ...current.colindancias[direction],
          [field]: value,
        },
      },
    }));
  }

  function generatePrivateContract(event) {
    event.preventDefault();
    const legal = savedUrbanizationLegal || sale.urbanizacion || sale.lote.urbanizacion_datos;
    generatePrivateSaleContractPdf({
      ...sale,
      urbanizacion: legal,
      lote: { ...sale.lote, urbanizacion_datos: legal },
    }, contractDraft);
    setContractDraft(null);
  }

  return (
    <section className="space-y-4" aria-labelledby="sale-documents-title">
      <header className="flex items-start gap-3">
        <SectionIcon kind="document" />
        <div>
        <h2 className="text-xl font-semibold text-slate-950" id="sale-documents-title">
          Documentación de la compraventa
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Plantillas generadas en el navegador; los archivos adjuntos se almacenan de forma privada.
        </p>
        </div>
      </header>

      {error ? <p className="form-alert" role="alert">{error}</p> : null}
      {notice ? <p className="form-alert" role="status">{notice}</p> : null}
      {loading ? <p role="status">Cargando documentación…</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {documentTypes.map(({ value, title }) => {
          const document = documentsByType[value];
          const isMinuta = value === "minuta";
          const replacementAllowed = !document || canReplaceSaleDocument(document.estado);
          const saleNotCanceled = sale.estado !== "cancelada";
          const uploadAllowed = saleNotCanceled
            && replacementAllowed
            && (!isMinuta || requirements.puedeEmitir);
          const signed = document ? signedUrls[document.id] : null;

          return (
            <article className="form-card form-stack border-t-4 border-t-emerald-700" key={value}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <SectionIcon kind={isMinuta ? "minuta" : "document"} />
                  <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
                </div>
                {document ? <DocumentStatus status={document.estado} /> : null}
              </div>

              {isMinuta ? (
                <MinutaChecklist
                  requirements={requirements}
                  saldo={sale.saldo_pendiente}
                  moneda={sale.moneda}
                  saleNotCanceled={saleNotCanceled}
                />
              ) : null}

              <button
                className="btn-secondary self-start"
                disabled={!saleNotCanceled || (isMinuta && !requirements.puedeEmitir)}
                onClick={isMinuta ? downloadTemplate : openPrivateContractForm}
                type="button"
              >
                {isMinuta ? "Descargar plantilla de Minuta PDF" : "Preparar / Descargar plantilla PDF"}
              </button>

              {!isMinuta && contractDraft ? (
                <form
                  className="form-section form-stack border border-brand/20 bg-[#FAFAF7]"
                  onSubmit={generatePrivateContract}
                >
                  <div>
                    <h4 className="font-semibold text-brand">Revisar datos del documento privado</h4>
                    <p className="mt-1 text-sm text-slate-600">
                      Guarda los datos del vendedor/a para reutilizarlos en futuros contratos. Los demás cambios solo se usan para esta descarga.
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      Selecciona el tratamiento de cada parte para ajustar las cláusulas y firmas. No se deduce del nombre ni se guarda para contratos futuros.
                    </p>
                  </div>
                  {!(savedUrbanizationLegal || sale.urbanizacion || sale.lote.urbanizacion_datos)?.propietario_nombre
                    || !(savedUrbanizationLegal || sale.urbanizacion || sale.lote.urbanizacion_datos)?.propietario_ci ? (
                    <p className="form-alert" role="status">
                      Completa y guarda el nombre y C.I. del vendedor/a una vez para que aparezcan en futuros contratos.
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ContractInput
                      label="Nombre completo del vendedor/a"
                      onChange={(value) => updateContractField("propietario_nombre", value)}
                      required
                      value={contractDraft.propietario_nombre}
                    />
                    <ContractInput
                      label="C.I. del vendedor/a"
                      onChange={(value) => updateContractField("propietario_ci", value)}
                      required
                      value={contractDraft.propietario_ci}
                    />
                    <ContractSelect
                      label="Tratamiento contractual del vendedor/a"
                      onChange={(value) => updateContractField("propietario_tratamiento", value)}
                      required
                      value={contractDraft.propietario_tratamiento}
                    />
                    <ContractInput
                      label="Nombre completo del comprador/a"
                      onChange={(value) => updateContractField("comprador_nombre", value)}
                      required
                      value={contractDraft.comprador_nombre}
                    />
                    <ContractInput
                      label="C.I. del comprador/a"
                      onChange={(value) => updateContractField("comprador_ci", value)}
                      required
                      value={contractDraft.comprador_ci}
                    />
                    <ContractSelect
                      label="Tratamiento contractual del comprador/a"
                      onChange={(value) => updateContractField("comprador_tratamiento", value)}
                      required
                      value={contractDraft.comprador_tratamiento}
                    />
                    <ContractInput
                      label="Fecha del documento (después de “Trinidad,”)"
                      onChange={(value) => updateContractField("fecha_documento", value)}
                      required
                      value={contractDraft.fecha_documento}
                    />
                  </div>
                  <button
                    className="btn-secondary self-start"
                    disabled={
                      busy === "seller-data"
                      || !contractDraft.propietario_nombre.trim()
                      || !contractDraft.propietario_ci.trim()
                    }
                    onClick={saveSellerData}
                    type="button"
                  >
                    {busy === "seller-data" ? "Guardando datos…" : "Guardar datos del vendedor/a"}
                  </button>

                  <fieldset className="form-stack">
                    <legend className="font-semibold text-slate-800">Colindancias y medidas del lote</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {cardinalSides.map(({ key, label }) => (
                        <div className="grid gap-2 rounded-lg border border-border-subtle bg-white p-3" key={key}>
                          <h5 className="font-semibold text-slate-800">AL {label.toUpperCase()}</h5>
                          <ContractInput
                            id={`contract-boundary-${key}-reference`}
                            label="Colinda con"
                            onChange={(value) => updateBoundaryField(key, "referencia", value)}
                            value={contractDraft.colindancias[key].referencia}
                          />
                          <ContractInput
                            id={`contract-boundary-${key}-meters`}
                            label="Medida (metros)"
                            onChange={(value) => updateBoundaryField(key, "metros", value)}
                            value={contractDraft.colindancias[key].metros}
                          />
                        </div>
                      ))}
                    </div>
                  </fieldset>

                  {sale.tipo === "cuotas" ? (
                    <fieldset className="form-stack">
                      <legend className="font-semibold text-slate-800">Condiciones de financiamiento</legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <ContractInput
                          label={`Cuota inicial (${sale.moneda})`}
                          min="0"
                          onChange={(value) => updateContractField("cuota_inicial", value)}
                          required
                          step="0.01"
                          type="number"
                          value={contractDraft.cuota_inicial}
                        />
                        <ContractInput
                          label="Cantidad de cuotas mensuales"
                          min="1"
                          onChange={(value) => updateContractField("cantidad_cuotas", value)}
                          required
                          step="1"
                          type="number"
                          value={contractDraft.cantidad_cuotas}
                        />
                        <ContractInput
                          label={`Monto de cada cuota (${sale.moneda})`}
                          min="0.01"
                          onChange={(value) => updateContractField("monto_cuota", value)}
                          required
                          step="0.01"
                          type="number"
                          value={contractDraft.monto_cuota}
                        />
                        <ContractInput
                          label="Tipo de cambio referencial (Bs por USD)"
                          min="0.01"
                          onChange={(value) => updateContractField("tipo_cambio_bob", value)}
                          required
                          step="0.01"
                          type="number"
                          value={contractDraft.tipo_cambio_bob}
                        />
                      </div>
                    </fieldset>
                  ) : (
                    <div className="rounded-lg border border-border-subtle bg-white p-3 text-sm text-slate-700">
                      Precio al contado: <strong>{sale.precio_final} {sale.moneda}</strong>. Forma de pago:{" "}
                      <strong>{sale.forma_pago}</strong>.
                    </div>
                  )}

                  <div className="form-actions">
                    <button className="btn-primary" type="submit">Generar y descargar PDF</button>
                    <button className="btn-secondary" onClick={() => setContractDraft(null)} type="button">
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : null}

              {document ? (
                <div className="rounded-xl border border-border-subtle bg-white p-4">
                  <h4 className="font-semibold text-slate-800">Documento adjunto y datos de venta</h4>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <DocumentField label="Archivo" value={document.nombre_archivo || "Sin nombre"} />
                    <DocumentField label="Cliente" value={sale.cliente.nombre} />
                    <DocumentField
                      label="Lote / manzano"
                      value={`${sale.lote.numero} / ${sale.lote.manzano.codigo || sale.lote.manzano.numero}`}
                    />
                    <DocumentField label="Precio final" value={`${sale.precio_final} ${sale.moneda}`} />
                    <DocumentField label="Estado de revisión" value={statusLabel(document.estado)} />
                    <DocumentField label="Revisor" value={document.revisor_email || "No revisado"} />
                    {document.observaciones ? (
                      <DocumentField label="Observaciones" value={document.observaciones} />
                    ) : null}
                  </dl>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      className="btn-secondary"
                      disabled={busy === `url:${document.id}`}
                      onClick={() => requestSignedUrl(document)}
                      type="button"
                    >
                      {busy === `url:${document.id}` ? "Generando enlace…" : "Generar enlace temporal"}
                    </button>
                    {signed ? (
                      <a
                        className="text-sm font-semibold text-brand underline"
                        href={signed.url}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Abrir / descargar PDF ({signed.name})
                      </a>
                    ) : null}
                  </div>
                  {signed ? (
                    <p className="mt-2 text-xs text-slate-600" role="status">
                      El enlace temporal vence en cinco minutos.
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-slate-600">Todavía no hay un archivo adjunto.</p>
              )}

              {!isMinuta && document && canReviewSaleDocument(document.estado) ? (
                <div className="form-section form-stack">
                  <label className="form-label" htmlFor={`document-observations-${document.id}`}>
                    Observaciones (obligatorias para observar)
                    <textarea
                      className="form-control min-h-24"
                      id={`document-observations-${document.id}`}
                      maxLength={2000}
                      onChange={(event) => setObservations(event.target.value)}
                      value={observations}
                    />
                  </label>
                  <div className="form-actions">
                    <button
                      className="btn-primary"
                      disabled={busy === `review:${document.id}`}
                      onClick={() => reviewDocument(document.id, "aprobado")}
                      type="button"
                    >
                      Aprobar documento
                    </button>
                    <button
                      className="btn-danger"
                      disabled={busy === `review:${document.id}`}
                      onClick={() => reviewDocument(document.id, "observado")}
                      type="button"
                    >
                      Observar documento
                    </button>
                  </div>
                </div>
              ) : null}

              {document?.estado === "aprobado" ? (
                <p className="text-sm text-emerald-800" role="status">
                  Documento aprobado. No se puede modificar ni reemplazar.
                </p>
              ) : null}

              {uploadAllowed ? (
                <form className="form-section form-stack" onSubmit={(event) => uploadDocument(event, value)}>
                  <label className="form-label">
                    {document ? "Adjuntar versión reemplazante (PDF, máximo 10 MB)" : "Adjuntar PDF firmado (máximo 10 MB)"}
                    <input
                      accept="application/pdf,.pdf"
                      className="form-control"
                      disabled={busy === `upload:${value}`}
                      name="archivo"
                      required
                      type="file"
                    />
                  </label>
                  <button className="btn-primary self-start" disabled={busy === `upload:${value}`} type="submit">
                    {busy === `upload:${value}` ? "Subiendo documento…" : "Subir documento"}
                  </button>
                </form>
              ) : null}

              {!saleNotCanceled ? (
                <p className="form-alert" role="status">La venta está cancelada; no admite nuevos documentos.</p>
              ) : null}
              {document && !replacementAllowed ? (
                <p className="text-sm text-slate-600">El archivo solo puede reemplazarse si está pendiente u observado.</p>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function SectionIcon({ kind }) {
  const icon = kind === "minuta"
    ? <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v5h5M10 13h5m-5 4h5" /></>
    : <><rect height="17" rx="2" width="14" x="5" y="3.5" /><path d="M8 8h8M8 12h8m-8 4h5" /></>;
  return (
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
      <svg className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
        {icon}
      </svg>
    </span>
  );
}

function MinutaChecklist({ requirements, saldo, moneda, saleNotCanceled }) {
  return (
    <div className="rounded-xl border border-border-subtle bg-white p-4">
      <h4 className="font-semibold text-slate-800">Requisitos para emitir la minuta</h4>
      <ul className="mt-2 space-y-1 text-sm">
        <li aria-label={requirements.saldoCero ? "Saldo cancelado" : "Saldo pendiente"}>
          {requirements.saldoCero ? "✓" : "○"} Saldo 0.00 {moneda} y venta totalmente pagada
          {!requirements.saldoCero ? ` (saldo actual: ${saldo} ${moneda})` : ""}
        </li>
        <li aria-label={requirements.documentoPrivadoAprobado ? "Documento privado aprobado" : "Documento privado pendiente"}>
          {requirements.documentoPrivadoAprobado ? "✓" : "○"} Documento privado aprobado
        </li>
      </ul>
      {!requirements.puedeEmitir || !saleNotCanceled ? (
        <p className="mt-2 text-sm text-amber-900" role="status">
          La plantilla y la carga de minuta permanecerán deshabilitadas hasta cumplir ambos requisitos y mientras la venta no esté cancelada.
        </p>
      ) : null}
    </div>
  );
}

function DocumentStatus({ status }) {
  const style = {
    pendiente_revision: "bg-amber-100 text-amber-900",
    aprobado: "bg-emerald-100 text-emerald-900",
    observado: "bg-red-100 text-red-900",
  }[status] || "bg-slate-100 text-slate-800";
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${style}`}>{statusLabel(status)}</span>;
}

function DocumentField({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd className="mt-1 break-words font-medium text-slate-800">{value}</dd>
    </div>
  );
}

function ContractInput({
  id: explicitId,
  label,
  onChange,
  required = false,
  type = "text",
  value,
  min,
  step,
}) {
  const id = explicitId || `contract-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className="form-label" htmlFor={id}>
      {label}
      <input
        className="form-control"
        id={id}
        min={min}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        step={step}
        type={type}
        value={value}
      />
    </label>
  );
}

function ContractSelect({ label, onChange, required = false, value }) {
  const id = `contract-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <label className="form-label" htmlFor={id}>
      {label}
      <select
        className="form-control"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        value={value}
      >
        <option value="">Selecciona el tratamiento</option>
        <option value="masculino">{label.includes("vendedor") ? "Vendedor / Propietario" : "Comprador"}</option>
        <option value="femenino">{label.includes("vendedor") ? "Vendedora / Propietaria" : "Compradora"}</option>
      </select>
    </label>
  );
}

function statusLabel(status) {
  return {
    pendiente_revision: "Pendiente de revisión",
    aprobado: "Aprobado",
    observado: "Observado",
  }[status] || status;
}

function addPdfField(pdf, label, value, y) {
  const text = `${label}: ${value ?? "—"}`;
  const lines = pdf.splitTextToSize(text, 170);
  const requiredHeight = lines.length * 5 + 3;
  if (y + requiredHeight > 270) {
    pdf.addPage();
    y = 20;
  }
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(35, 35, 35);
  pdf.text(lines, 20, y);
  return y + requiredHeight;
}

function errorMessage(error, fallback) {
  return error instanceof ApiClientError ? error.message : fallback;
}
