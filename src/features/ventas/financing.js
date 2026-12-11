const MONEY_PATTERN = /^(0|[1-9]\d{0,11})(?:\.(\d{1,2}))?$/;

export const FINANCING_YEAR_PRESETS = [1, 2, 3, 5, 6, 8, 10];
export const MIN_FINANCING_YEARS = 1;
export const MAX_FINANCING_YEARS = 30;

export function parseMoneyToCents(value) {
  if (value == null) return null;
  const text = String(value).trim();
  const match = MONEY_PATTERN.exec(text);
  if (!match) return null;
  const whole = Number(match[1]);
  const frac = Number((match[2] || "").padEnd(2, "0"));
  return whole * 100 + frac;
}

export function formatCents(cents) {
  if (!Number.isFinite(cents)) return "0.00";
  const sign = cents < 0 ? "-" : "";
  const abs = Math.round(Math.abs(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}

export function calculateFinancingPlan({
  precio_final: precioFinal,
  cuota_inicial: cuotaInicial = "0",
  plazo_anios: plazoAnios,
}) {
  const priceCents = parseMoneyToCents(precioFinal);
  if (priceCents == null || priceCents <= 0) return null;

  const normalizedInitial = cuotaInicial == null || String(cuotaInicial).trim() === ""
    ? "0"
    : String(cuotaInicial).trim();
  const initialCents = parseMoneyToCents(normalizedInitial);
  if (initialCents == null || initialCents < 0 || initialCents >= priceCents) {
    return null;
  }

  const parsedYears = Number(String(plazoAnios ?? "").trim());
  if (!Number.isInteger(parsedYears) || parsedYears < MIN_FINANCING_YEARS || parsedYears > MAX_FINANCING_YEARS) {
    return null;
  }

  const financedCents = priceCents - initialCents;
  const totalCuotas = parsedYears * 12;
  // Matches PostgreSQL ROUND((precio_final - cuota_inicial) / total_cuotas, 2) half-away-from-zero.
  const monthlyCents = Math.floor((financedCents * 2 + totalCuotas) / (2 * totalCuotas));
  if (monthlyCents <= 0) return null;

  const ultimaCuotaCents = financedCents - monthlyCents * (totalCuotas - 1);

  return {
    precio_final: formatCents(priceCents),
    cuota_inicial: formatCents(initialCents),
    saldo_financiar: formatCents(financedCents),
    plazo_anios: parsedYears,
    total_cuotas: totalCuotas,
    monto_cuota_mensual: formatCents(monthlyCents),
    ultima_cuota_estimada: formatCents(ultimaCuotaCents),
    ajuste_ultima_cuota: ultimaCuotaCents !== monthlyCents,
  };
}

export function getSaleInstallmentSummary(sale) {
  if (!sale || sale.tipo !== "cuotas") return null;
  const totalCuotas = Number(sale.total_cuotas);
  if (!Number.isInteger(totalCuotas) || totalCuotas < 1 || !sale.monto_cuota_mensual) {
    return null;
  }

  const monthlyCents = parseMoneyToCents(sale.monto_cuota_mensual);
  if (monthlyCents == null || monthlyCents <= 0) return null;

  const initialCents = parseMoneyToCents(sale.cuota_inicial ?? "0") ?? 0;
  const priceCents = parseMoneyToCents(sale.precio_final) ?? 0;
  const paidCents = parseMoneyToCents(sale.total_pagado) ?? 0;
  const balanceCents = parseMoneyToCents(sale.saldo_pendiente) ?? 0;
  const financedCents = Math.max(0, priceCents - initialCents);

  let cuotasPagadas;
  if (balanceCents === 0 || sale.estado === "totalmente_pagada") {
    cuotasPagadas = totalCuotas;
  } else {
    const paidFinancedCents = Math.max(0, paidCents - initialCents);
    const rawCount = Math.floor(paidFinancedCents / monthlyCents);
    cuotasPagadas = Math.min(Math.max(0, totalCuotas - 1), rawCount);
  }

  return {
    cuotaInicial: formatCents(initialCents),
    plazoAnios: sale.plazo_anios ?? Math.round(totalCuotas / 12),
    totalCuotas,
    cuotasPagadas,
    montoCuotaMensual: sale.monto_cuota_mensual,
    saldoFinanciar: formatCents(financedCents),
  };
}

export function getDefaultPaymentAmount(sale) {
  if (!sale) return "";
  const balanceCents = parseMoneyToCents(sale.saldo_pendiente);
  if (balanceCents == null || balanceCents <= 0) return "";

  if (sale.tipo === "cuotas" && sale.monto_cuota_mensual) {
    const monthlyCents = parseMoneyToCents(sale.monto_cuota_mensual);
    if (monthlyCents != null && monthlyCents > 0) {
      return balanceCents < monthlyCents ? sale.saldo_pendiente : sale.monto_cuota_mensual;
    }
  }

  return "";
}
