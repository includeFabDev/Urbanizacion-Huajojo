"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.2;

export default function ImageZoomModal({ imageUrl, title, open, onClose }) {
  const dialogRef = useRef(null);
  const viewportRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;
    if (!dialog.open) dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  function clampOffset(nextOffset, nextZoom) {
    const viewport = viewportRef.current;
    const image = imageRef.current;
    if (!viewport || !image || nextZoom <= MIN_ZOOM) return { x: 0, y: 0 };

    const maxX = Math.max(0, (image.offsetWidth * nextZoom - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (image.offsetHeight * nextZoom - viewport.clientHeight) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nextOffset.x)),
      y: Math.min(maxY, Math.max(-maxY, nextOffset.y)),
    };
  }

  function changeZoom(nextZoom) {
    const boundedZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(boundedZoom);
    setOffset((current) => clampOffset(current, boundedZoom));
  }

  function resetZoom() {
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  }

  function startDrag(event) {
    if (zoom <= MIN_ZOOM || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      offset,
    };
  }

  function moveDrag(event) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setOffset(clampOffset({
      x: drag.offset.x + event.clientX - drag.x,
      y: drag.offset.y + event.clientY - drag.y,
    }, zoom));
  }

  function stopDrag(event) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }

  function handleWheel(event) {
    event.preventDefault();
    changeZoom(zoom + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
  }

  if (!open || !imageUrl) return null;

  return (
    <dialog
      aria-labelledby="image-zoom-title"
      className="fixed inset-0 m-0 h-dvh w-screen max-h-none max-w-none overflow-hidden border-0 bg-slate-950/95 p-3 text-white backdrop:bg-black/70 sm:p-6"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onClose={onClose}
      ref={dialogRef}
    >
      <div className="flex h-full flex-col gap-3">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base" id="image-zoom-title">
            {title || "Vista ampliada"}
          </h2>
          <div aria-label="Controles de zoom" className="flex items-center gap-2" role="group">
            <button
              aria-label="Alejar"
              className="rounded-lg border border-white/30 px-3 py-2 text-lg font-bold hover:bg-white/10 disabled:opacity-40"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
              type="button"
            >
              −
            </button>
            <output aria-live="polite" className="min-w-14 text-center text-sm font-semibold">
              {Math.round(zoom * 100)}%
            </output>
            <button
              aria-label="Acercar"
              className="rounded-lg border border-white/30 px-3 py-2 text-lg font-bold hover:bg-white/10 disabled:opacity-40"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
              type="button"
            >
              +
            </button>
            <button
              className="rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold hover:bg-white/10"
              onClick={resetZoom}
              type="button"
            >
              100%
            </button>
            <button
              aria-label="Cerrar vista ampliada"
              autoFocus
              className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-200"
              onClick={onClose}
              type="button"
            >
              Cerrar
            </button>
          </div>
        </header>

        <div
          aria-label="Imagen ampliable; usa la rueda para acercar, doble clic para alternar zoom y arrastra para desplazarte"
          className={`flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black/30 ${zoom > MIN_ZOOM ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
          onDoubleClick={() => changeZoom(zoom === MIN_ZOOM ? 2 : MIN_ZOOM)}
          onPointerCancel={stopDrag}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onWheel={handleWheel}
          ref={viewportRef}
          role="group"
          tabIndex={0}
        >
          <Image
            alt={title || "Imagen ampliada"}
            className="max-h-full max-w-full select-none object-contain"
            draggable={false}
            height={2400}
            ref={imageRef}
            sizes="100vw"
            src={imageUrl}
            style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})` }}
            unoptimized
            width={3200}
          />
        </div>
        <p className="text-center text-xs text-white/70">
          Zoom: rueda del ratón o controles · Doble clic: alternar · Arrastra para recorrer
        </p>
      </div>
    </dialog>
  );
}
