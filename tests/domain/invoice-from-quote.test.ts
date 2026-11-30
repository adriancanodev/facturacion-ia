import { describe, expect, it } from "vitest";

import { computeDocumentTotals } from "@/lib/domain/document-totals";
import { invoiceInputSchema } from "@/lib/domain/invoice";
import {
  canConvertToInvoice,
  quoteToInvoiceDraft,
  type QuoteForInvoice,
} from "@/lib/domain/invoice-from-quote";
import { QUOTE_STATUSES, type QuoteStatus } from "@/lib/domain/quote-status";

const QUOTE_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const CLIENT_ID = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";

// Presupuesto tal como llega de la BD: líneas desordenadas y numeric como number.
const acceptedQuote: QuoteForInvoice = {
  id: QUOTE_ID,
  status: "accepted",
  client_id: CLIENT_ID,
  irpf_rate: 15,
  notes: "  Validez de 30 días.  ",
  lines: [
    { position: 2, description: "Mantenimiento", quantity: 12, unit_price: 49.9, vat_rate: 21 },
    { position: 0, description: "Diseño de la web", quantity: 1.5, unit_price: 10.01, vat_rate: 10 },
    { position: 1, description: "Libro", quantity: 3, unit_price: 0, vat_rate: 4 },
    { position: 3, description: "Formación", quantity: 0.25, unit_price: 1234.56, vat_rate: 0 },
  ],
};

describe("canConvertToInvoice", () => {
  it("solo un presupuesto aceptado se puede facturar", () => {
    expect(canConvertToInvoice("accepted")).toBe(true);
  });

  it.each(["draft", "sent", "rejected"] as const)("%s no se puede facturar", (status) => {
    expect(canConvertToInvoice(status)).toBe(false);
  });

  it("cubre todos los estados de presupuesto", () => {
    const convertible = QUOTE_STATUSES.filter(canConvertToInvoice);
    expect(convertible).toEqual(["accepted"]);
  });
});

describe("quoteToInvoiceDraft", () => {
  it("copia cliente, IRPF, notas y quote_id, con plazo de 30 días", () => {
    const result = quoteToInvoiceDraft(acceptedQuote);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.draft).toMatchObject({
      quote_id: QUOTE_ID,
      client_id: CLIENT_ID,
      payment_terms_days: 30,
      irpf_rate: 1500,
      notes: "  Validez de 30 días.  ",
    });
  });

  it("copia las líneas en el orden de position e intactas, en céntimos/centésimas", () => {
    const result = quoteToInvoiceDraft(acceptedQuote);
    if (!result.ok) throw new Error("debería convertirse");

    expect(result.draft.lines).toEqual([
      { description: "Diseño de la web", quantity_hundredths: 150, unit_price_cents: 1001, vat_rate: 10 },
      { description: "Libro", quantity_hundredths: 300, unit_price_cents: 0, vat_rate: 4 },
      { description: "Mantenimiento", quantity_hundredths: 1200, unit_price_cents: 4990, vat_rate: 21 },
      { description: "Formación", quantity_hundredths: 25, unit_price_cents: 123456, vat_rate: 0 },
    ]);
  });

  it("no modifica el presupuesto de entrada", () => {
    const before = structuredClone(acceptedQuote);
    quoteToInvoiceDraft(acceptedQuote);
    expect(acceptedQuote).toEqual(before);
  });

  it("notas null e IRPF 0 se mantienen", () => {
    const result = quoteToInvoiceDraft({ ...acceptedQuote, notes: null, irpf_rate: 0 });
    if (!result.ok) throw new Error("debería convertirse");
    expect(result.draft.notes).toBeNull();
    expect(result.draft.irpf_rate).toBe(0);
  });

  it("tiene la forma de la salida de invoiceInputSchema y sirve para computeDocumentTotals", () => {
    const result = quoteToInvoiceDraft(acceptedQuote);
    if (!result.ok) throw new Error("debería convertirse");

    const { quote_id: _quoteId, ...input } = result.draft;
    const viaForm = invoiceInputSchema.parse({
      client_id: CLIENT_ID,
      payment_terms_days: "30",
      irpf_rate: "15",
      notes: "  Validez de 30 días.  ",
      lines: [
        { description: "Diseño de la web", quantity: "1,5", unit_price: "10,01", vat_rate: "10" },
        { description: "Libro", quantity: "3", unit_price: "0", vat_rate: "4" },
        { description: "Mantenimiento", quantity: "12", unit_price: "49,90", vat_rate: "21" },
        { description: "Formación", quantity: "0,25", unit_price: "1234,56", vat_rate: "0" },
      ],
    });
    // El esquema recorta las notas; la conversión las copia tal cual estaban guardadas.
    expect(input).toEqual({ ...viaForm, notes: "  Validez de 30 días.  " });

    const totals = computeDocumentTotals(input.lines, input.irpf_rate);
    // Bases: 15,02 + 0 + 598,80 + 308,64 = 922,46.
    expect(totals.subtotal).toBe(92246);
  });

  it.each(["draft", "sent", "rejected"] satisfies QuoteStatus[])(
    "un presupuesto %s devuelve quote_not_accepted",
    (status) => {
      expect(quoteToInvoiceDraft({ ...acceptedQuote, status })).toEqual({
        ok: false,
        error: "quote_not_accepted",
      });
    },
  );

  it("lanza RangeError si una línea guardada tiene un IVA imposible", () => {
    const corrupt = {
      ...acceptedQuote,
      lines: [{ position: 0, description: "X", quantity: 1, unit_price: 1, vat_rate: 16 }],
    };
    expect(() => quoteToInvoiceDraft(corrupt)).toThrow(RangeError);
  });

  it("lanza RangeError si un numeric guardado tiene más de 2 decimales", () => {
    const corrupt = {
      ...acceptedQuote,
      lines: [{ position: 0, description: "X", quantity: 1, unit_price: 1.005, vat_rate: 21 }],
    };
    expect(() => quoteToInvoiceDraft(corrupt)).toThrow(RangeError);
  });
});
