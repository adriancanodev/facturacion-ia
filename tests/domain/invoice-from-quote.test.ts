import { describe, expect, it } from "vitest";

import { computeDocumentTotals } from "@/lib/domain/document-totals";
import { invoiceInputSchema } from "@/lib/domain/invoice";
import {
  canConvertToInvoice,
  quoteToInvoiceDraft,
  validateInvoiceDraft,
  type InvoiceDraftFromQuote,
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

describe("validateInvoiceDraft", () => {
  function draftOf(quote: QuoteForInvoice): InvoiceDraftFromQuote {
    const result = quoteToInvoiceDraft(quote);
    if (!result.ok) throw new Error("debería convertirse");
    return result.draft;
  }

  function line(position: number, description = `Línea ${position}`) {
    return { position, description, quantity: 1, unit_price: 10, vat_rate: 21 };
  }

  it("un borrador correcto pasa y conserva quote_id, líneas e importes", () => {
    const draft = draftOf(acceptedQuote);
    const result = validateInvoiceDraft(draft);
    if (!result.ok) throw new Error("debería ser válido");

    expect(result.draft.quote_id).toBe(QUOTE_ID);
    expect(result.draft.lines).toEqual(draft.lines);
    expect(result.draft.irpf_rate).toBe(1500);
    expect(result.draft.payment_terms_days).toBe(30);
    expect(computeDocumentTotals(result.draft.lines, result.draft.irpf_rate).subtotal).toBe(92246);
  });

  it("recorta las notas como el formulario y convierte las vacías en null", () => {
    const trimmed = validateInvoiceDraft(draftOf(acceptedQuote));
    if (!trimmed.ok) throw new Error("debería ser válido");
    expect(trimmed.draft.notes).toBe("Validez de 30 días.");

    const blank = validateInvoiceDraft(draftOf({ ...acceptedQuote, notes: "   " }));
    if (!blank.ok) throw new Error("debería ser válido");
    expect(blank.draft.notes).toBeNull();

    const none = validateInvoiceDraft(draftOf({ ...acceptedQuote, notes: null }));
    if (!none.ok) throw new Error("debería ser válido");
    expect(none.draft.notes).toBeNull();
  });

  it("acepta IRPF 0 y precios 0", () => {
    const result = validateInvoiceDraft(
      draftOf({
        ...acceptedQuote,
        irpf_rate: 0,
        lines: [{ position: 0, description: "Gratis", quantity: 1, unit_price: 0, vat_rate: 0 }],
      }),
    );
    if (!result.ok) throw new Error("debería ser válido");
    expect(result.draft.irpf_rate).toBe(0);
    expect(result.draft.lines[0].unit_price_cents).toBe(0);
  });

  it("acepta IRPF con decimales (7,5 %)", () => {
    const result = validateInvoiceDraft(draftOf({ ...acceptedQuote, irpf_rate: 7.5 }));
    if (!result.ok) throw new Error("debería ser válido");
    expect(result.draft.irpf_rate).toBe(750);
  });

  it("acepta exactamente 1 y 100 líneas", () => {
    const one = validateInvoiceDraft(draftOf({ ...acceptedQuote, lines: [line(0)] }));
    expect(one.ok).toBe(true);

    const hundred = Array.from({ length: 100 }, (_, index) => line(index));
    expect(validateInvoiceDraft(draftOf({ ...acceptedQuote, lines: hundred })).ok).toBe(true);
  });

  it("rechaza un presupuesto sin líneas", () => {
    const result = validateInvoiceDraft(draftOf({ ...acceptedQuote, lines: [] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.path?.[0] === "lines")).toBe(true);
  });

  it("rechaza un presupuesto con más de 100 líneas", () => {
    const lines = Array.from({ length: 101 }, (_, index) => line(index));
    const result = validateInvoiceDraft(draftOf({ ...acceptedQuote, lines }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.message)).toContain(
      "Una factura puede tener como máximo 100 líneas.",
    );
  });

  it("rechaza una descripción en blanco", () => {
    const result = validateInvoiceDraft(
      draftOf({ ...acceptedQuote, lines: [line(0), line(1, "   ")] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0].path).toEqual(["lines", 1, "description"]);
  });

  it("rechaza un total que no cabe en numeric(12,2)", () => {
    const huge = {
      position: 0,
      description: "Enorme",
      quantity: 9999999999.99,
      unit_price: 9999999999.99,
      vat_rate: 21,
    };
    const result = validateInvoiceDraft(draftOf({ ...acceptedQuote, lines: [huge] }));
    expect(result.ok).toBe(false);
  });

  it("rechaza si la suma de líneas válidas desborda el total", () => {
    const big = (position: number) => ({
      position,
      description: "Grande",
      quantity: 1,
      unit_price: 9999999999.99,
      vat_rate: 21,
    });
    const result = validateInvoiceDraft(draftOf({ ...acceptedQuote, lines: [big(0), big(1)] }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.message)).toContain(
      "El total de la factura es demasiado grande.",
    );
  });

  it("no modifica el borrador de entrada", () => {
    const draft = draftOf(acceptedQuote);
    const before = structuredClone(draft);
    validateInvoiceDraft(draft);
    expect(draft).toEqual(before);
  });
});
