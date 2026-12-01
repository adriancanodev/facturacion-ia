import { describe, expect, it } from "vitest";

import {
  buildInvoiceWhatsAppMessage,
  buildWhatsAppUrl,
  WHATSAPP_SHARE_URL,
  type InvoiceWhatsAppMessageInput,
} from "@/lib/domain/invoice-whatsapp";

const BASE_INPUT: InvoiceWhatsAppMessageInput = {
  invoiceNumber: "2026-0001",
  clientName: "Talleres Pérez S.L.",
  formattedTotal: "1.210,00 €",
  formattedDueDate: "31/12/2026",
  isOverdue: false,
};

describe("buildInvoiceWhatsAppMessage", () => {
  it("genera el mensaje de envío si la factura no está vencida", () => {
    expect(buildInvoiceWhatsAppMessage(BASE_INPUT)).toBe(
      "Hola, Talleres Pérez S.L.: te envío los datos de la factura 2026-0001, " +
        "por importe de 1.210,00 €, con vencimiento el 31/12/2026. Gracias.",
    );
  });

  it("genera el recordatorio de pago si la factura está vencida", () => {
    expect(buildInvoiceWhatsAppMessage({ ...BASE_INPUT, isOverdue: true })).toBe(
      "Hola, Talleres Pérez S.L.: te recuerdo que la factura 2026-0001, " +
        "por importe de 1.210,00 €, venció el 31/12/2026 y sigue pendiente de pago. " +
        "¿Podrías confirmarme cuándo se realizará el pago? Gracias.",
    );
  });

  it("recorta los espacios de los extremos de cada texto", () => {
    const message = buildInvoiceWhatsAppMessage({
      ...BASE_INPUT,
      invoiceNumber: "  2026-0001 ",
      clientName: "\tTalleres Pérez S.L. \n",
    });
    expect(message).toContain("Hola, Talleres Pérez S.L.: ");
    expect(message).toContain("la factura 2026-0001, ");
  });

  it("admite un total de 0,00 €", () => {
    expect(buildInvoiceWhatsAppMessage({ ...BASE_INPUT, formattedTotal: "0,00 €" })).toContain(
      "por importe de 0,00 €,",
    );
  });

  it.each([
    ["invoiceNumber", "el número de factura"],
    ["clientName", "el nombre del cliente"],
    ["formattedTotal", "el total"],
    ["formattedDueDate", "la fecha de vencimiento"],
  ] as const)("lanza un error si %s está vacío", (field, label) => {
    expect(() => buildInvoiceWhatsAppMessage({ ...BASE_INPUT, [field]: "" })).toThrow(label);
    expect(() => buildInvoiceWhatsAppMessage({ ...BASE_INPUT, [field]: "   " })).toThrow(label);
  });

  it("no muta la entrada", () => {
    const input = { ...BASE_INPUT, clientName: "  Ana  ", isOverdue: true };
    const copy = structuredClone(input);
    buildInvoiceWhatsAppMessage(Object.freeze(input));
    expect(input).toEqual(copy);
  });
});

describe("buildWhatsAppUrl", () => {
  it("empieza exactamente por https://wa.me/?text= y no lleva número", () => {
    const url = buildWhatsAppUrl("Hola");
    expect(WHATSAPP_SHARE_URL).toBe("https://wa.me/?text=");
    expect(url.startsWith("https://wa.me/?text=")).toBe(true);
    expect(url).toBe("https://wa.me/?text=Hola");
  });

  it("codifica los espacios como %20 y el euro en UTF-8", () => {
    expect(buildWhatsAppUrl("Total 10 €")).toBe("https://wa.me/?text=Total%2010%20%E2%82%AC");
  });

  it("codifica los caracteres reservados de la URL", () => {
    const url = buildWhatsAppUrl("a&b?c#d+e%f/g=h");
    expect(url).toBe("https://wa.me/?text=a%26b%3Fc%23d%2Be%25f%2Fg%3Dh");
  });

  it("decodificar el parámetro devuelve exactamente el mensaje con caracteres especiales", () => {
    const message = buildInvoiceWhatsAppMessage({
      ...BASE_INPUT,
      clientName: 'Peña & Ñúñez "La Única" + 100% #1 ¿sí?\nSegunda línea\r\nTercera',
      isOverdue: true,
    });
    const url = buildWhatsAppUrl(message);
    const encoded = url.slice(WHATSAPP_SHARE_URL.length);

    expect(encoded).not.toMatch(/[ &?#+"\n\r€ñÑúÚ]/);
    expect(decodeURIComponent(encoded)).toBe(message);
    expect(new URL(url).searchParams.get("text")).toBe(message);
  });

  it("el parámetro text es el único de la query aunque el mensaje lleve & y =", () => {
    const url = new URL(buildWhatsAppUrl("x&phone=34600000000"));
    expect([...url.searchParams.keys()]).toEqual(["text"]);
    expect(url.pathname).toBe("/");
  });

  it("lanza un error si el mensaje está vacío", () => {
    expect(() => buildWhatsAppUrl("")).toThrow("vacío");
    expect(() => buildWhatsAppUrl("  \n ")).toThrow("vacío");
  });
});
