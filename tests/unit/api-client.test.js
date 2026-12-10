import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../../src/lib/api/client.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("deja que el navegador establezca el boundary de multipart/form-data", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: true }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const body = new FormData();
    body.set("tipo", "minuta");

    await apiRequest("/api/v1/ventas/id/documentos", { method: "POST", body });

    expect(fetchMock.mock.calls[0][1].headers).toEqual({});
    expect(fetchMock.mock.calls[0][1].body).toBe(body);
  });

  it("mantiene Content-Type JSON para cuerpos no multipart", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/api/v1/ventas/id/documentos/doc-id", {
      method: "PATCH",
      body: JSON.stringify({ estado: "aprobado" }),
    });

    expect(fetchMock.mock.calls[0][1].headers).toEqual({
      "Content-Type": "application/json",
    });
  });
});
