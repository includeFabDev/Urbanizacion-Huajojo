"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { apiRequest } from "@/lib/api/client";
import ImageZoomModal from "@/features/lotes/components/ImageZoomModal";
import {
  createPublicLoteImageUrl,
  validateLotePlanFile,
} from "@/features/lotes/images";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function LoteImageManager({ loteId, imagePath, onImageChange, title }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [zoomOpen, setZoomOpen] = useState(false);
  const previewUrlRef = useRef("");
  const imageUrl = createPublicLoteImageUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    imagePath,
  );
  const displayedUrl = previewUrl || imageUrl;
  const displayedIsPdf = file
    ? file.type === "application/pdf"
    : Boolean(imagePath?.toLowerCase().endsWith(".pdf"));
  const displayedIsImage = file
    ? IMAGE_TYPES.has(file.type)
    : Boolean(imageUrl && !displayedIsPdf);
  const displayTitle = title || "Plano/croquis del lote";

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  function selectFile(nextFile) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const nextPreviewUrl = nextFile ? URL.createObjectURL(nextFile) : "";
    previewUrlRef.current = nextPreviewUrl;
    setPreviewUrl(nextPreviewUrl);
    setFile(nextFile);
  }

  async function upload() {
    setMessage("");
    const validation = await validateLotePlanFile(file);
    if (!validation.valid) {
      setMessage(validation.message);
      return;
    }

    setBusy(true);
    try {
      const body = new FormData();
      body.append("imagen", file);
      const result = await apiRequest(`/api/v1/lotes/${loteId}/imagen`, {
        method: "POST",
        body,
      });
      onImageChange(result.data.imagen_path);
      selectFile(null);
      setMessage("El plano/croquis del lote se actualizó correctamente.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeImage() {
    if (!window.confirm("¿Eliminar la imagen actual de este lote?")) return;
    setBusy(true);
    setMessage("");
    try {
      await apiRequest(`/api/v1/lotes/${loteId}/imagen`, { method: "DELETE" });
      onImageChange(null);
      setMessage("El plano/croquis del lote se eliminó correctamente.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="form-section" aria-labelledby="lot-image-title">
      <div>
        <h2 className="form-section-title" id="lot-image-title">Plano / Croquis del Lote (UH-12)</h2>
        <p className="field-help">Plano o fotografía pública, PDF/JPEG/PNG/WebP; tamaño máximo 5 MB.</p>
      </div>
      {displayedUrl ? (
        displayedIsPdf ? (
          <div className="overflow-hidden rounded-lg border border-border-subtle">
            <iframe className="h-96 w-full bg-slate-100" src={`${displayedUrl}#toolbar=1&navpanes=0`} title={`${displayTitle} · visor PDF`} />
            <a className="block bg-slate-50 px-3 py-2 text-sm font-semibold text-brand underline" href={displayedUrl} target="_blank" rel="noreferrer">
              Abrir o descargar el plano PDF
            </a>
          </div>
        ) : displayedIsImage ? (
          <>
            <button
              aria-label={`Ampliar ${displayTitle}`}
              className="group relative block max-h-96 w-full overflow-hidden rounded-lg border border-border-subtle bg-slate-100"
              onClick={() => setZoomOpen(true)}
              type="button"
            >
              <Image
                alt={displayTitle}
                className="max-h-96 w-full object-contain"
                height={900}
                src={displayedUrl}
                unoptimized
                width={1200}
              />
              <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 px-3 py-2 text-left text-xs font-semibold text-white">
                Ampliar croquis
              </span>
            </button>
            <ImageZoomModal
              imageUrl={displayedIsImage ? displayedUrl : ""}
              onClose={() => setZoomOpen(false)}
              open={zoomOpen && displayedIsImage}
              title={displayTitle}
            />
          </>
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
            La vista previa no está disponible para este archivo. Se validará antes de cargarlo.
          </p>
        )
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
          Este lote aún no tiene un plano/croquis individual.
        </p>
      )}
      <div className="form-stack">
        <label className="form-label" htmlFor="lot-image-file">
          {imagePath ? "Seleccionar un archivo para reemplazarlo" : "Seleccionar plano/croquis"}
          <input
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="form-control"
            disabled={busy}
            id="lot-image-file"
            onChange={(event) => {
              selectFile(event.target.files?.[0] ?? null);
              setMessage("");
            }}
            type="file"
          />
        </label>
        <div className="form-actions">
          <button className="btn-primary" disabled={busy || !file} onClick={upload} type="button">
            {busy ? "Cargando archivo…" : imagePath ? "Subir y reemplazar" : "Subir plano/croquis"}
          </button>
          {imagePath ? (
            <button className="btn-danger" disabled={busy} onClick={removeImage} type="button">
              Eliminar plano/croquis actual
            </button>
          ) : null}
        </div>
      </div>
      {message ? (
        <p className={message.includes("correctamente") ? "text-sm text-emerald-800" : "form-alert"} role={message.includes("correctamente") ? "status" : "alert"}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
