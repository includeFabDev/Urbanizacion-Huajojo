import { describe, expect, it } from "vitest";
import {
  buildPrivateSaleContractClauses,
  calculateMonthlyPaymentBob,
  formatInstallmentDuration,
  getPrivateSaleContractDefaults,
} from "../../src/features/ventas/pdf/privateSaleContract.js";

const legalData = {
  propietario_nombre: "María Propietaria",
  propietario_ci: "1234567",
  superficie_total_m2: "34960.69",
  ubicacion_legal: "zona este de la ciudad",
  codigo_catastral: "7-ZE-1G",
  matricula_ddrr: "8.01.1.01.0026319 asiento Nº 1",
  escritura_publica: "Nº 678 de fecha 05 de octubre 2019",
};

function makeSale(overrides = {}) {
  return {
    id: "12345678-1234-1234-1234-123456789012",
    tipo: "contado",
    precio_final: "50000.00",
    moneda: "USD",
    forma_pago: "Transferencia bancaria",
    tipo_cambio_bob: "6.96",
    lote: {
      numero: "12",
      superficie_m2: "300.00",
      manzano: { codigo: "A", numero: "1" },
      urbanizacion_datos: legalData,
      lados: [],
    },
    cliente: {
      nombre: "Juan Comprador",
      identificacion: "7654321",
    },
    ...overrides,
  };
}

function makeContract(overrides = {}) {
  return {
    propietario_nombre: "María Propietaria",
    propietario_ci: "1234567",
    propietario_tratamiento: "femenino",
    comprador_nombre: "Juan Comprador",
    comprador_ci: "7654321",
    comprador_tratamiento: "masculino",
    fecha_documento: "10 de diciembre de 2026",
    tipo_cambio_bob: "6.96",
    cuota_inicial: "5000.00",
    cantidad_cuotas: "72",
    monto_cuota: "625.00",
    colindancias: {
      norte: { referencia: "Lote 11", metros: "10.00" },
      sur: { referencia: "Calle", metros: "10.00" },
      este: { referencia: "Lote 13", metros: "30.00" },
      oeste: { referencia: "Área verde", metros: "30.00" },
    },
    ...overrides,
  };
}

describe("plantilla de documento privado de venta", () => {
  it("forma las cláusulas de una venta al contado con pago y saneamiento", () => {
    const result = buildPrivateSaleContractClauses(makeSale(), makeContract());
    expect(result.clauses[2].text).toContain("adquirir al contado");
    expect(result.clauses[4].text).toContain("cancela en su totalidad al contado mediante Transferencia bancaria");
    expect(result.clauses[5].text).toContain("evicción y saneamiento de ley");
    expect(result.clauses[3].text).toContain("AL NORTE con Lote 11, con un frente de 10,00 mt.");
    expect(result.clauses[6].text).toContain("firmamos el presente documento en triple ejemplar de un mismo tenor y para un solo efecto legal.");
  });

  it("forma las cláusulas de crédito, duración y conversión mensual a bolivianos", () => {
    const sale = makeSale({ tipo: "cuotas" });
    const result = buildPrivateSaleContractClauses(sale, makeContract());
    expect(result.clauses[2].text).toContain("mediante crédito a 72 meses (6 años)");
    expect(result.clauses[4].text).toContain("625,00 DÓLARES AMERICANOS");
    expect(result.clauses[4].text).toContain("4.350,00 BOLIVIANOS");
    expect(result.clauses[5].text).toContain("incumplimiento al pago de tres (3) cuotas");
    expect(result.clauses[5].text).toContain("a favor de la vendedora");
    expect(result.clauses[6].text).toContain("la vendedora y el comprador");
    expect(formatInstallmentDuration(18)).toBe("1 año y 6 meses");
  });

  it("adapta las cláusulas y firmas al tratamiento seleccionado para cada parte", () => {
    const result = buildPrivateSaleContractClauses(
      makeSale(),
      makeContract({
        propietario_tratamiento: "masculino",
        comprador_tratamiento: "femenino",
      }),
    );

    expect(result.clauses[1].text).toContain("el único y legítimo propietario");
    expect(result.clauses[4].text).toContain("la compradora cancela");
    expect(result.clauses[4].text).toContain("el vendedor haber recibido");
    expect(result.clauses[5].text).toContain("El vendedor garantiza");
    expect(result.clauses[6].text).toContain("el vendedor y la compradora");
    expect(result.clauses[6].text).toContain("la compradora acepta");
    expect(result.sellerRole).toBe("VENDEDOR / PROPIETARIO");
    expect(result.buyerRole).toBe("COMPRADORA");
  });

  it("no genera cláusulas si no se selecciona el tratamiento de ambas partes", () => {
    expect(() => buildPrivateSaleContractClauses(
      makeSale(),
      makeContract({ propietario_tratamiento: "" }),
    )).toThrow("Selecciona el tratamiento contractual del vendedor/a.");
  });

  it("usa moneda local sin convertir nuevamente y convierte USD al tipo de cambio", () => {
    expect(calculateMonthlyPaymentBob(100, "USD", 6.96)).toBeCloseTo(696);
    expect(calculateMonthlyPaymentBob(100, "BOB", 6.96)).toBe(100);
  });

  it("precarga comprador y colindancias disponibles y explicita las faltantes", () => {
    const sale = makeSale({
      cliente: { nombre_completo: "Juan Nombre Completo", numero_documento: "7654321" },
      lote: {
        ...makeSale().lote,
        lados: [
          { direccion: "AL NORTE", longitud_m: "10.00", referencia: "Lote 11" },
          { direccion: "Sur", longitud_m: "10.00", referencia: null },
        ],
      },
    });
    const values = getPrivateSaleContractDefaults(sale, new Date("2026-12-10T12:00:00Z"));
    expect(values.comprador_nombre).toBe("Juan Nombre Completo");
    expect(values.comprador_ci).toBe("7654321");
    expect(values.colindancias.norte).toEqual({ referencia: "Lote 11", metros: "10.00" });
    expect(values.colindancias.sur).toEqual({ referencia: "No especificado", metros: "10.00" });
    expect(values.colindancias.este).toEqual({ referencia: "No especificado", metros: "" });
  });

  it("mantiene los datos faltantes visibles en vez de atribuir colindancias inventadas", () => {
    const result = buildPrivateSaleContractClauses(
      makeSale({ lote: { ...makeSale().lote, lados: [] } }),
      makeContract({
        colindancias: {
          norte: { referencia: "", metros: "" },
          sur: { referencia: "", metros: "" },
          este: { referencia: "", metros: "" },
          oeste: { referencia: "", metros: "" },
        },
      }),
    );
    expect(result.clauses[3].text).toContain("AL NORTE con No especificado, con un frente de No especificada mt.");
  });

  it("precarga automáticamente el plan de financiamiento desde las columnas de la venta", () => {
    const financedSale = makeSale({
      tipo: "cuotas",
      cuota_inicial: "0.00",
      plazo_anios: 5,
      total_cuotas: 60,
      monto_cuota_mensual: "833.33",
    });
    const values = getPrivateSaleContractDefaults(financedSale, new Date("2026-12-10T12:00:00Z"));
    expect(values.cuota_inicial).toBe("0.00");
    expect(values.cantidad_cuotas).toBe("60");
    expect(values.monto_cuota).toBe("833.33");
  });
});
