export function canReplaceSaleDocument(status) {
  return status === "pendiente_revision" || status === "observado";
}

export function canReviewSaleDocument(status) {
  return canTransitionSaleDocumentReview(status, "aprobado")
    || canTransitionSaleDocumentReview(status, "observado");
}

export function canTransitionSaleDocumentReview(status, nextStatus) {
  return status === "pendiente_revision"
    && (nextStatus === "aprobado" || nextStatus === "observado");
}

export function getMinutaRequirements(sale, documents) {
  const saldoCero = sale?.saldo_pendiente === "0.00"
    && sale?.estado === "totalmente_pagada";
  const documentoPrivadoAprobado = documents.some(
    (document) => document.tipo === "documento_privado" && document.estado === "aprobado",
  );

  return {
    saldoCero,
    documentoPrivadoAprobado,
    puedeEmitir: saldoCero && documentoPrivadoAprobado,
  };
}
