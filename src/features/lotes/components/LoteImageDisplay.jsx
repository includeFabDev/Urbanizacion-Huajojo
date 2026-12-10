"use client";

import Image from "next/image";
import { useState } from "react";
import { createPublicLoteImageUrl } from "@/features/lotes/images";
import ImageZoomModal from "@/features/lotes/components/ImageZoomModal";

const topographicPlan = "/planos/plano-topografico.pdf";

export default function LoteImageDisplay({ imagePath, alt, compact = false }) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const imageUrl = createPublicLoteImageUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    imagePath,
  );
  const height = compact ? "h-44" : "h-72 sm:h-[26rem]";

  if (imageUrl && imagePath.toLowerCase().endsWith(".pdf")) {
    return (
      <div className={`${height} relative overflow-hidden bg-slate-50`}>
        <iframe
          aria-label={alt}
          className="h-full w-full"
          loading="lazy"
          src={`${imageUrl}#toolbar=1&navpanes=0&view=FitH`}
          title={alt}
        />
        <a
          className="absolute inset-x-0 bottom-0 bg-white/95 px-3 py-2 text-xs font-semibold text-brand underline"
          href={imageUrl}
          rel="noreferrer"
          target="_blank"
        >
          Abrir o descargar plano PDF
        </a>
      </div>
    );
  }

  if (imageUrl) {
    return (
      <>
        <button
          aria-label={`Ampliar croquis: ${alt}`}
          className={`${height} group relative block w-full overflow-hidden bg-slate-100 text-left`}
          onClick={() => setZoomOpen(true)}
          type="button"
        >
          <Image
            alt={alt}
            className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
            loading="lazy"
            height={900}
            sizes={compact ? "(max-width: 640px) 100vw, 33vw" : "100vw"}
            src={imageUrl}
            unoptimized
            width={1200}
          />
          <span className="absolute inset-x-0 bottom-0 bg-slate-950/65 px-3 py-2 text-xs font-semibold text-white">
            Ampliar croquis
          </span>
        </button>
        <ImageZoomModal
          imageUrl={imageUrl}
          onClose={() => setZoomOpen(false)}
          open={zoomOpen}
          title={alt}
        />
      </>
    );
  }

  return (
    <div className={`${height} relative overflow-hidden bg-slate-50`}>
      <iframe
        aria-label="Vista de referencia del plano topográfico oficial"
        className="pointer-events-none absolute inset-0 h-full w-full"
        loading="lazy"
        src={`${topographicPlan}#toolbar=0&navpanes=0&view=FitH`}
        title="Plano topográfico oficial de la Urbanización Huajojó"
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-white/95 px-3 py-2 text-xs text-slate-700">
        <span>Plano topográfico oficial · referencia general</span>
        <a className="shrink-0 font-semibold text-brand underline" href={topographicPlan} target="_blank" rel="noreferrer">
          Abrir plano
        </a>
      </div>
    </div>
  );
}
