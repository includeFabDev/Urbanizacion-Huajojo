import { describe, expect, it } from "vitest";
import {
  reviewSaleDocumentSchema,
  uploadSaleDocumentSchema,
} from "../../src/features/ventas/schemas.js";
import {
  canReplaceSaleDocument,
  canReviewSaleDocument,
  canTransitionSaleDocumentReview,
  getMinutaRequirements,
} from "../../src/features/ventas/document-rules.js";
import { isValidPdfFile } from "../../src/features/ventas/pdf-validation.js";

describe("documentos de venta", () => {
  it("acepta PDF y tipo de documento permitidos y rechaza tipo o MIME no admitido", () => {
    const pdf = new File(["%PDF-1.7"], "venta.pdf", { type: "application/pdf" });
    expect(uploadSaleDocumentSchema.safeParse({
      tipo: "documento_privado",
      archivo: pdf,
    }).success).toBe(true);
    expect(uploadSaleDocumentSchema.safeParse({
      tipo: "contrato",
      archivo: pdf,
    }).success).toBe(false);
    expect(uploadSaleDocumentSchema.safeParse({
      tipo: "minuta",
      archivo: new File(["texto"], "minuta.txt", { type: "text/plain" }),
    }).success).toBe(false);
  });

  it("rechaza archivos mayores a 10 MB", () => {
    const oversizedPdf = new File(
      [new Uint8Array(10 * 1024 * 1024 + 1)],
      "grande.pdf",
      { type: "application/pdf" },
    );
    expect(uploadSaleDocumentSchema.safeParse({
      tipo: "minuta",
      archivo: oversizedPdf,
    }).success).toBe(false);
  });

  it("verifica cabecera y marcador final del contenido PDF", async () => {
    const validPdf = new File(["%PDF-1.7\nbody\n%%EOF"], "venta.pdf", {
      type: "application/pdf",
    });
    const fakePdf = new File(["esto no es PDF"], "falso.pdf", {
      type: "application/pdf",
    });
    expect(await isValidPdfFile(validPdf)).toBe(true);
    expect(await isValidPdfFile(fakePdf)).toBe(false);
  });

  it("requiere observaciones para observar y permite aprobar sin observaciones", () => {
    expect(reviewSaleDocumentSchema.safeParse({ estado: "observado" }).success).toBe(false);
    expect(reviewSaleDocumentSchema.safeParse({
      estado: "observado",
      observaciones: "Corregir los datos del lote.",
    }).success).toBe(true);
    expect(reviewSaleDocumentSchema.safeParse({ estado: "aprobado" }).success).toBe(true);
  });

  it("limita las transiciones de revisión y reemplazo de documentos aprobados", () => {
    expect(canReviewSaleDocument("pendiente_revision")).toBe(true);
    expect(canReviewSaleDocument("aprobado")).toBe(false);
    expect(canReviewSaleDocument("observado")).toBe(false);
    expect(canTransitionSaleDocumentReview("pendiente_revision", "aprobado")).toBe(true);
    expect(canTransitionSaleDocumentReview("pendiente_revision", "observado")).toBe(true);
    expect(canTransitionSaleDocumentReview("aprobado", "observado")).toBe(false);
    expect(canTransitionSaleDocumentReview("aprobado", "aprobado")).toBe(false);
    expect(canReplaceSaleDocument("pendiente_revision")).toBe(true);
    expect(canReplaceSaleDocument("observado")).toBe(true);
    expect(canReplaceSaleDocument("aprobado")).toBe(false);
  });

  it("habilita minuta solo con saldo cero y documento privado aprobado", () => {
    const paidSale = { estado: "totalmente_pagada", saldo_pendiente: "0.00" };
    const approvedPrivate = [{ tipo: "documento_privado", estado: "aprobado" }];
    expect(getMinutaRequirements(paidSale, approvedPrivate)).toEqual({
      saldoCero: true,
      documentoPrivadoAprobado: true,
      puedeEmitir: true,
    });
    expect(getMinutaRequirements(
      { ...paidSale, saldo_pendiente: "0.01" },
      approvedPrivate,
    ).puedeEmitir).toBe(false);
    expect(getMinutaRequirements(paidSale, []).puedeEmitir).toBe(false);
    expect(getMinutaRequirements(
      { estado: "vigente", saldo_pendiente: "0.00" },
      approvedPrivate,
    ).puedeEmitir).toBe(false);
  });
});
