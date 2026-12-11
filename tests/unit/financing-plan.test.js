import { describe, expect, it } from "vitest";
import {
  calculateFinancingPlan,
  getDefaultPaymentAmount,
  getSaleInstallmentSummary,
} from "../../src/features/ventas/financing.js";

describe("plan de financiamiento fijo para ventas a cuotas", () => {
  it("calcula el saldo a financiar, total de cuotas y cuota mensual fija exacta", () => {
    expect(calculateFinancingPlan({
      precio_final: "10000.00",
      cuota_inicial: "1000.00",
      plazo_anios: 5,
    })).toEqual({
      precio_final: "10000.00",
      cuota_inicial: "1000.00",
      saldo_financiar: "9000.00",
      plazo_anios: 5,
      total_cuotas: 60,
      monto_cuota_mensual: "150.00",
      ultima_cuota_estimada: "150.00",
      ajuste_ultima_cuota: false,
    });
  });

  it("detecta ajuste de centavos en la última cuota con redondeo consistente con PostgreSQL", () => {
    expect(calculateFinancingPlan({
      precio_final: "10000.00",
      cuota_inicial: "0",
      plazo_anios: 1,
    })).toEqual({
      precio_final: "10000.00",
      cuota_inicial: "0.00",
      saldo_financiar: "10000.00",
      plazo_anios: 1,
      total_cuotas: 12,
      monto_cuota_mensual: "833.33",
      ultima_cuota_estimada: "833.37",
      ajuste_ultima_cuota: true,
    });

    expect(calculateFinancingPlan({
      precio_final: "10000.00",
      cuota_inicial: "2000.00",
      plazo_anios: 1,
    })).toEqual({
      precio_final: "10000.00",
      cuota_inicial: "2000.00",
      saldo_financiar: "8000.00",
      plazo_anios: 1,
      total_cuotas: 12,
      monto_cuota_mensual: "666.67",
      ultima_cuota_estimada: "666.63",
      ajuste_ultima_cuota: true,
    });
  });

  it("devuelve null ante cuota inicial inválida o plazo menor a 1 año", () => {
    expect(calculateFinancingPlan({
      precio_final: "10000.00",
      cuota_inicial: "10000.00",
      plazo_anios: 5,
    })).toBeNull();
    expect(calculateFinancingPlan({
      precio_final: "10000.00",
      cuota_inicial: "1000.00",
      plazo_anios: 0,
    })).toBeNull();
  });

  it("calcula cuotas pagadas y monto prellenado descontando la cuota inicial", () => {
    const baseSale = {
      tipo: "cuotas",
      estado: "vigente",
      precio_final: "10000.00",
      cuota_inicial: "1000.00",
      plazo_anios: 5,
      total_cuotas: 60,
      monto_cuota_mensual: "150.00",
    };

    expect(getSaleInstallmentSummary({
      ...baseSale,
      total_pagado: "1000.00",
      saldo_pendiente: "9000.00",
    })).toEqual({
      cuotaInicial: "1000.00",
      plazoAnios: 5,
      totalCuotas: 60,
      cuotasPagadas: 0,
      montoCuotaMensual: "150.00",
      saldoFinanciar: "9000.00",
    });

    expect(getSaleInstallmentSummary({
      ...baseSale,
      total_pagado: "1450.00",
      saldo_pendiente: "8550.00",
    })?.cuotasPagadas).toBe(3);

    expect(getDefaultPaymentAmount({
      ...baseSale,
      total_pagado: "9900.00",
      saldo_pendiente: "100.00",
    })).toBe("100.00");

    expect(getDefaultPaymentAmount({
      ...baseSale,
      total_pagado: "1450.00",
      saldo_pendiente: "8550.00",
    })).toBe("150.00");

    expect(getSaleInstallmentSummary({
      ...baseSale,
      estado: "totalmente_pagada",
      total_pagado: "10000.00",
      saldo_pendiente: "0.00",
    })?.cuotasPagadas).toBe(60);
  });

  it("mantiene compatibilidad con ventas al contado o ventas a cuotas heredadas sin plan", () => {
    const legacyInstallmentSale = {
      tipo: "cuotas",
      estado: "vigente",
      precio_final: "5000.00",
      total_pagado: "1000.00",
      saldo_pendiente: "4000.00",
      cuota_inicial: null,
      plazo_anios: null,
      total_cuotas: null,
      monto_cuota_mensual: null,
    };

    expect(getSaleInstallmentSummary(legacyInstallmentSale)).toBeNull();
    expect(getDefaultPaymentAmount(legacyInstallmentSale)).toBe("");
    expect(getSaleInstallmentSummary({ tipo: "contado", saldo_pendiente: "0.00" })).toBeNull();
  });
});
