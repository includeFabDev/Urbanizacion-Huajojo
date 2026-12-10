import { describe, expect, it, vi } from "vitest";
import { updateUrbanizationLegalDataSchema } from "../../src/features/ventas/schemas.js";

vi.mock("server-only", () => ({}));

const { updateActiveUrbanizationLegalData } = await import(
  "../../src/server/repositories/urbanizaciones.js"
);

function makeSupabase(rows, updatedRow) {
  const calls = { update: null, filter: null };
  const query = {
    select: vi.fn(() => query),
    limit: vi.fn(async () => ({ data: rows, error: null })),
    update: vi.fn((fields) => {
      calls.update = fields;
      return query;
    }),
    eq: vi.fn((column, value) => {
      calls.filter = { column, value };
      return query;
    }),
    maybeSingle: vi.fn(async () => ({ data: updatedRow, error: null })),
  };
  return {
    client: { from: vi.fn(() => query) },
    calls,
    query,
  };
}

describe("datos legales de urbanización", () => {
  it("valida nombre y C.I. y admite campos registrales opcionales", () => {
    const parsed = updateUrbanizationLegalDataSchema.safeParse({
      propietario_nombre: " María Propietaria ",
      propietario_ci: "1234567",
      superficie_total_m2: "34960.69",
      ubicacion_legal: "Trinidad",
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data.propietario_nombre).toBe("María Propietaria");
    expect(parsed.data.superficie_total_m2).toBe(34960.69);
    expect(updateUrbanizationLegalDataSchema.safeParse({
      propietario_nombre: "María Propietaria",
    }).success).toBe(false);
    expect(updateUrbanizationLegalDataSchema.safeParse({
      propietario_nombre: "María Propietaria",
      propietario_ci: "1234567",
      unexpected: "value",
    }).success).toBe(false);
  });

  it("actualiza solo la urbanización única encontrada y devuelve la fila persistida", async () => {
    const saved = {
      id: "urbanization-id",
      propietario_nombre: "María Propietaria",
      propietario_ci: "1234567",
    };
    const supabase = makeSupabase([{ id: saved.id }], saved);
    const result = await updateActiveUrbanizationLegalData(supabase.client, {
      propietario_nombre: saved.propietario_nombre,
      propietario_ci: saved.propietario_ci,
    });

    expect(supabase.client.from).toHaveBeenCalledWith("urbanizaciones");
    expect(supabase.query.select).toHaveBeenCalledWith("id");
    expect(supabase.calls.filter).toEqual({ column: "id", value: saved.id });
    expect(supabase.calls.update).toEqual({
      propietario_nombre: saved.propietario_nombre,
      propietario_ci: saved.propietario_ci,
    });
    expect(result.data).toEqual(saved);
  });

  it("rechaza seleccionar una fila si existen varias urbanizaciones", async () => {
    const supabase = makeSupabase([{ id: "first" }, { id: "second" }], null);
    const result = await updateActiveUrbanizationLegalData(supabase.client, {
      propietario_nombre: "María Propietaria",
      propietario_ci: "1234567",
    });

    expect(result.ambiguous).toBe(true);
    expect(supabase.query.update).not.toHaveBeenCalled();
  });
});
