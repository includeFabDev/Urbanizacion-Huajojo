"use client";

import InteractiveUrbanizacionMap from "@/features/lotes/components/InteractiveUrbanizacionMap";

export default function UrbanizacionPlanosViewer({ lots, focusRequest, lotsError }) {
  return <InteractiveUrbanizacionMap focusRequest={focusRequest} lots={lots} lotsError={lotsError} />;
}
