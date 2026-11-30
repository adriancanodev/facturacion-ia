import { describe, expect, it } from "vitest";

import { formatPaymentTermsDays, invoiceClientForDisplay } from "@/lib/domain/invoice-client";

const CURRENT_CLIENT = { name: "Cliente Actual S.L.", tax_id: "B12345678" };
const SNAPSHOT = {
  name: "Cliente al Emitir S.L.",
  tax_id: "B87654321",
  address: "Calle Mayor 1, Madrid",
  email: null,
};

describe("invoiceClientForDisplay", () => {
  it("en el borrador muestra el cliente actual", () => {
    expect(invoiceClientForDisplay("draft", null, CURRENT_CLIENT)).toEqual({
      name: "Cliente Actual S.L.",
      taxId: "B12345678",
    });
  });

  it("en el borrador ignora un snapshot aunque lo hubiera", () => {
    expect(invoiceClientForDisplay("draft", SNAPSHOT, CURRENT_CLIENT)?.name).toBe(
      "Cliente Actual S.L.",
    );
  });

  it("en el borrador sin cliente unido devuelve null", () => {
    expect(invoiceClientForDisplay("draft", null, null)).toBeNull();
  });

  it.each(["issued", "paid"] as const)(
    "en una factura %s muestra el snapshot y no el cliente actual",
    (status) => {
      expect(invoiceClientForDisplay(status, SNAPSHOT, CURRENT_CLIENT)).toEqual({
        name: "Cliente al Emitir S.L.",
        taxId: "B87654321",
      });
    },
  );

  it("en una emitida no necesita el cliente actual", () => {
    expect(invoiceClientForDisplay("issued", SNAPSHOT, null)?.name).toBe("Cliente al Emitir S.L.");
  });

  it("ignora los campos extra del snapshot", () => {
    expect(
      invoiceClientForDisplay("issued", { ...SNAPSHOT, phone: "600000000" }, null),
    ).toEqual({ name: "Cliente al Emitir S.L.", taxId: "B87654321" });
  });

  it.each([
    ["null", null],
    ["un texto", "Cliente"],
    ["un array", [SNAPSHOT]],
    ["sin nombre", { tax_id: "B87654321" }],
    ["con el nombre vacío", { name: "   ", tax_id: "B87654321" }],
    ["con el nombre no textual", { name: 42, tax_id: "B87654321" }],
    ["sin NIF", { name: "Cliente" }],
  ])("lanza en una emitida con un snapshot %s", (_label, snapshot) => {
    expect(() => invoiceClientForDisplay("issued", snapshot, CURRENT_CLIENT)).toThrow(
      /client_snapshot no válido/,
    );
  });

  it("lanza también en una cobrada con snapshot nulo", () => {
    expect(() => invoiceClientForDisplay("paid", null, CURRENT_CLIENT)).toThrow();
  });
});

describe("formatPaymentTermsDays", () => {
  it("usa el singular con 1 día", () => {
    expect(formatPaymentTermsDays(1)).toBe("1 día");
  });

  it.each([
    [0, "0 días"],
    [2, "2 días"],
    [30, "30 días"],
    [120, "120 días"],
  ])("con %i devuelve %s", (days, expected) => {
    expect(formatPaymentTermsDays(days)).toBe(expected);
  });

  it.each([-1, 121, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "lanza con un plazo fuera de rango o no entero (%s)",
    (days) => {
      expect(() => formatPaymentTermsDays(days)).toThrow(RangeError);
    },
  );
});
