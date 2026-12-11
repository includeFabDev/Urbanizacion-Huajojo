import { z } from "zod";
import {
  calculateFinancingPlan,
  MAX_FINANCING_YEARS,
  MIN_FINANCING_YEARS,
  parseMoneyToCents,
} from "./financing.js";

const moneyPattern = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;
const moneyString = z.string().regex(moneyPattern, "Usa un importe con hasta dos decimales.");
const positiveMoney = moneyString.refine(
  (value) => /[1-9]/.test(value),
  "El importe debe ser mayor que cero.",
);
const currency = z.string().regex(/^[A-Z]{3}$/, "Usa un código de moneda de tres letras.");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha válida.").refine(
  (value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  },
  "Selecciona una fecha válida.",
);
const optionalText = (max) => z.string().trim().max(max).optional().transform((value) => value || null);
const customerFields = {
  nombre: z.string().trim().min(1, "El nombre del cliente es obligatorio.").max(160),
  identificacion: optionalText(80),
  telefono: optionalText(40),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional().transform((value) => value || null),
  direccion: optionalText(240),
};

export const customerSchema = z.object(customerFields).strict();

export const customerQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

const financingYears = z.union([
  z.number().int(),
  z.string().trim().regex(/^\d+$/, "Ingresa un plazo en años entero válido."),
]).transform(Number).pipe(
  z.number()
    .int()
    .min(MIN_FINANCING_YEARS, "El plazo mínimo es 1 año.")
    .max(MAX_FINANCING_YEARS, `El plazo máximo es ${MAX_FINANCING_YEARS} años.`),
);

export const createSaleSchema = z.object({
  lote_id: z.string().uuid(),
  cliente_id: z.string().uuid().optional(),
  cliente: customerSchema.optional(),
  tipo: z.enum(["contado", "cuotas"]),
  precio_final: positiveMoney,
  moneda: currency,
  forma_pago: z.string().trim().min(1).max(120),
  fecha_venta: dateOnly,
  cuota_inicial: moneyString.nullable().optional(),
  plazo_anios: financingYears.nullable().optional(),
}).strict().superRefine((value, ctx) => {
  if (Boolean(value.cliente_id) === Boolean(value.cliente)) {
    ctx.addIssue({
      code: "custom",
      path: ["cliente_id"],
      message: "Selecciona un cliente existente o registra uno nuevo.",
    });
  }

  if (value.tipo === "contado") {
    if (value.cuota_inicial != null) {
      ctx.addIssue({
        code: "custom",
        path: ["cuota_inicial"],
        message: "Las ventas al contado no llevan cuota inicial.",
      });
    }
    if (value.plazo_anios != null) {
      ctx.addIssue({
        code: "custom",
        path: ["plazo_anios"],
        message: "Las ventas al contado no llevan plazo en años.",
      });
    }
    return;
  }

  if (value.plazo_anios == null) {
    ctx.addIssue({
      code: "custom",
      path: ["plazo_anios"],
      message: "Indica el plazo en años para la venta a cuotas.",
    });
  }

  const priceCents = parseMoneyToCents(value.precio_final);
  const initialCents = parseMoneyToCents(value.cuota_inicial ?? "0");
  if (priceCents != null && initialCents != null && initialCents >= priceCents) {
    ctx.addIssue({
      code: "custom",
      path: ["cuota_inicial"],
      message: "La cuota inicial debe ser menor que el precio final.",
    });
  } else if (value.plazo_anios != null) {
    const plan = calculateFinancingPlan({
      precio_final: value.precio_final,
      cuota_inicial: value.cuota_inicial ?? "0",
      plazo_anios: value.plazo_anios,
    });
    if (!plan) {
      ctx.addIssue({
        code: "custom",
        path: ["plazo_anios"],
        message: "El saldo a financiar dividido entre las cuotas debe ser mayor a cero.",
      });
    }
  }
}).transform((value) => {
  if (value.tipo === "contado") {
    const rest = { ...value };
    delete rest.cuota_inicial;
    delete rest.plazo_anios;
    return rest;
  }
  return {
    ...value,
    cuota_inicial: value.cuota_inicial ?? "0.00",
  };
});

const legalUrbanizationText = (max) => z.string().trim().min(1).max(max);
const legalUrbanizationArea = z.union([
  z.number(),
  z.string().regex(/^\d+(?:\.\d{1,2})?$/),
]).transform(Number).pipe(
  z.number().finite().positive().max(9999999999.99),
);

export const updateUrbanizationLegalDataSchema = z.object({
  propietario_nombre: legalUrbanizationText(160),
  propietario_ci: legalUrbanizationText(80),
  superficie_total_m2: legalUrbanizationArea.optional(),
  ubicacion_legal: legalUrbanizationText(500).optional(),
  codigo_catastral: legalUrbanizationText(100).optional(),
  matricula_ddrr: legalUrbanizationText(160).optional(),
  escritura_publica: legalUrbanizationText(200).optional(),
}).strict();

export const saleListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const createPaymentSchema = z.object({
  idempotency_key: z.string().uuid(),
  monto: positiveMoney,
  moneda: currency,
  medio_pago: z.string().trim().min(1).max(80),
  fecha_pago: dateOnly,
}).strict();

export const saleDocumentTypeSchema = z.enum(["documento_privado", "minuta"]);

export const uploadSaleDocumentSchema = z.object({
  tipo: saleDocumentTypeSchema,
  archivo: z.file().mime("application/pdf").max(10 * 1024 * 1024),
}).strict();

export const reviewSaleDocumentSchema = z.object({
  estado: z.enum(["aprobado", "observado"]),
  observaciones: z.string().trim().max(2000).optional(),
}).strict().refine(
  (value) => value.estado !== "observado" || Boolean(value.observaciones),
  {
    path: ["observaciones"],
    message: "Indica las observaciones para devolver el documento.",
  },
);

export const paymentIdSchema = z.string().uuid();
