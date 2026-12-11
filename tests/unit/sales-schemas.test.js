import { describe, expect, it } from "vitest";
import {
  createPaymentSchema,
  createSaleSchema,
  customerSchema,
} from "../../src/features/ventas/schemas.js";

const lotId = "8f83a783-b74d-4425-b8e9-75f44303bf2f";
const customerId = "f1394ac8-0e61-4d15-9b71-c9af8e8f4d28";

describe("contratos de ventas y pagos", () => {
  it("acepta venta a cuotas con plan de financiamiento sin cambiar precisión monetaria", () => {
    const result = createSaleSchema.safeParse({
      lote_id: lotId,
      cliente_id: customerId,
      tipo: "cuotas",
      precio_final: "1234.50",
      cuota_inicial: "234.50",
      plazo_anios: 5,
      moneda: "BOB",
      forma_pago: "Acuerdo directo",
      fecha_venta: "2026-11-19",
    });

    expect(result.success).toBe(true);
    expect(result.data.precio_final).toBe("1234.50");
    expect(result.data.cuota_inicial).toBe("234.50");
    expect(result.data.plazo_anios).toBe(5);
    expect(result.data.tipo).toBe("cuotas");
  });

  it("valida cuota inicial y plazo en años para cuotas y rechaza campos de financiamiento al contado", () => {
    const base = {
      lote_id: lotId,
      cliente_id: customerId,
      precio_final: "10000.00",
      moneda: "USD",
      forma_pago: "Transferencia",
      fecha_venta: "2026-11-19",
    };

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "cuotas",
      plazo_anios: "3",
    }).data?.cuota_inicial).toBe("0.00");

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "cuotas",
      cuota_inicial: "0.00",
    }).success).toBe(false);

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "cuotas",
      cuota_inicial: "10000.00",
      plazo_anios: 2,
    }).success).toBe(false);

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "cuotas",
      cuota_inicial: "-1.00",
      plazo_anios: 2,
    }).success).toBe(false);

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "cuotas",
      cuota_inicial: "100.00",
      plazo_anios: 0,
    }).success).toBe(false);

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "contado",
      cuota_inicial: "100.00",
    }).success).toBe(false);

    expect(createSaleSchema.safeParse({
      ...base,
      tipo: "contado",
    }).success).toBe(true);
  });

  it("exige elegir exactamente un cliente existente o nuevo", () => {
    const common = {
      lote_id: lotId,
      tipo: "contado",
      precio_final: "100.00",
      moneda: "USD",
      forma_pago: "Contado",
      fecha_venta: "2026-11-19",
    };

    expect(createSaleSchema.safeParse({
      ...common,
      cliente_id: customerId,
      cliente: { nombre: "Ana" },
    }).success).toBe(false);
    expect(createSaleSchema.safeParse(common).success).toBe(false);
  });

  it("rechaza valores monetarios no positivos o con precisión mayor a centavos", () => {
    expect(customerSchema.safeParse({ nombre: "Ana" }).success).toBe(true);
    for (const monto of ["0.00", "0", "-1.00", "1.001", "1000000000000.00"]) {
      expect(createPaymentSchema.safeParse({
        idempotency_key: "fd2e09b5-ade6-44e1-9af0-994a6e2d17e7",
        monto,
        moneda: "USD",
        medio_pago: "Efectivo",
        fecha_pago: "2026-11-19",
      }).success).toBe(false);
    }
  });

  it("rechaza fechas inexistentes y exige clave de idempotencia UUID", () => {
    const result = createPaymentSchema.safeParse({
      idempotency_key: "intento-no-idempotente",
      monto: "1.25",
      moneda: "USD",
      medio_pago: "Efectivo",
      fecha_pago: "2026-02-30",
    });
    expect(result.success).toBe(false);
  });

  it("acepta importes válidos con dos decimales y rechaza moneda fuera del patrón", () => {
    const common = {
      idempotency_key: "fd2e09b5-ade6-44e1-9af0-994a7e2d17e7",
      monto: "123.45",
      medio_pago: "Efectivo",
      fecha_pago: "2026-11-23",
    };
    expect(createPaymentSchema.safeParse({ ...common, moneda: "USD" }).success).toBe(true);
    expect(createPaymentSchema.safeParse({ ...common, moneda: "usd" }).success).toBe(false);
    expect(createPaymentSchema.safeParse({ ...common, moneda: "US" }).success).toBe(false);
  });

  it("rechaza importes con más de dos decimales o sin parte positiva", () => {
    const common = {
      idempotency_key: "fd2e09b5-ade6-44e1-9af0-994a7e2d17e7",
      moneda: "USD",
      medio_pago: "Efectivo",
      fecha_pago: "2026-11-23",
    };
    for (const monto of ["0.00", "12.345", "-1.00", "1000000000000.00"]) {
      expect(createPaymentSchema.safeParse({ ...common, monto }).success).toBe(false);
    }
  });
});
