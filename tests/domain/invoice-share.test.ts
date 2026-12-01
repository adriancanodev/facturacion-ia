import { describe, expect, it } from "vitest";

import { buildInvoiceShareLabels, isShareCancellation } from "@/lib/domain/invoice-share";

describe("buildInvoiceShareLabels", () => {
  it("usa textos de envío si la factura no está vencida", () => {
    expect(buildInvoiceShareLabels("2026-0001", false)).toEqual({
      linkText: "Enviar por WhatsApp",
      linkAriaLabel: "Enviar por WhatsApp la factura 2026-0001 (se abre en una pestaña nueva)",
      shareText: "Compartir factura",
      shareAriaLabel: "Compartir factura 2026-0001, con el PDF adjunto",
    });
  });

  it("usa textos de recordatorio si la factura está vencida", () => {
    expect(buildInvoiceShareLabels("2026-0001", true)).toEqual({
      linkText: "Recordar pago por WhatsApp",
      linkAriaLabel:
        "Recordar pago por WhatsApp de la factura 2026-0001 (se abre en una pestaña nueva)",
      shareText: "Recordar pago",
      shareAriaLabel: "Recordar pago de la factura 2026-0001, con el PDF adjunto",
    });
  });

  it.each([false, true])(
    "cada aria-label empieza por su texto visible (WCAG 2.5.3), vencida=%s",
    (isOverdue) => {
      const labels = buildInvoiceShareLabels("2026-0001", isOverdue);
      expect(labels.linkAriaLabel.startsWith(labels.linkText)).toBe(true);
      expect(labels.shareAriaLabel.startsWith(labels.shareText)).toBe(true);
    },
  );

  it("admite números de cinco o más cifras", () => {
    expect(buildInvoiceShareLabels("2026-10000", false).shareAriaLabel).toBe(
      "Compartir factura 2026-10000, con el PDF adjunto",
    );
  });

  it("recorta los espacios de los extremos del número", () => {
    expect(buildInvoiceShareLabels("  2026-0001  ", false).shareAriaLabel).toBe(
      "Compartir factura 2026-0001, con el PDF adjunto",
    );
  });

  it.each(["", "   "])("lanza un error si el número está vacío (%j)", (number) => {
    expect(() => buildInvoiceShareLabels(number, false)).toThrow(/número de factura/);
  });
});

describe("isShareCancellation", () => {
  it("es true para un DOMException AbortError (el usuario cierra la hoja)", () => {
    expect(isShareCancellation(new DOMException("Share canceled", "AbortError"))).toBe(true);
  });

  it("es true para cualquier objeto con name AbortError", () => {
    expect(isShareCancellation({ name: "AbortError" })).toBe(true);
  });

  it.each([
    ["NotAllowedError", new DOMException("Sin gesto", "NotAllowedError")],
    ["DataError", new DOMException("Datos", "DataError")],
    ["Error genérico", new Error("fallo")],
    ["TypeError", new TypeError("fallo")],
  ])("es false para %s", (_label, error) => {
    expect(isShareCancellation(error)).toBe(false);
  });

  it.each([null, undefined, "AbortError", 0, {}])("es false para valores no error (%j)", (value) => {
    expect(isShareCancellation(value)).toBe(false);
  });
});
