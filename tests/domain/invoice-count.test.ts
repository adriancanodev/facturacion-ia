import { describe, expect, it } from "vitest";

import { formatInvoiceCount, formatUnpaidInvoiceCount } from "@/lib/domain/invoice-count";

describe("formatInvoiceCount", () => {
  it("usa el singular con 1", () => {
    expect(formatInvoiceCount(1)).toBe("1 factura");
  });

  it.each([
    [0, "0 facturas"],
    [2, "2 facturas"],
    [15, "15 facturas"],
    [1000, "1000 facturas"],
  ])("usa el plural con %s", (count, expected) => {
    expect(formatInvoiceCount(count)).toBe(expected);
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])(
    "lanza RangeError con un número no válido: %s",
    (count) => {
      expect(() => formatInvoiceCount(count)).toThrow(RangeError);
    },
  );
});

describe("formatUnpaidInvoiceCount", () => {
  it("concuerda en singular con 1", () => {
    expect(formatUnpaidInvoiceCount(1)).toBe("1 factura emitida sin cobrar");
  });

  it.each([
    [0, "0 facturas emitidas sin cobrar"],
    [2, "2 facturas emitidas sin cobrar"],
    [7, "7 facturas emitidas sin cobrar"],
  ])("concuerda en plural con %s", (count, expected) => {
    expect(formatUnpaidInvoiceCount(count)).toBe(expected);
  });

  it.each([-3, 0.1, Number.NaN])("lanza RangeError con un número no válido: %s", (count) => {
    expect(() => formatUnpaidInvoiceCount(count)).toThrow(RangeError);
  });
});
