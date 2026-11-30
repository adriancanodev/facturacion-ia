import { numericToHundredths, type StoredDocumentLine } from "./document-form";
import { isVatRate, type VatRate } from "./document-totals";
import { DEFAULT_PAYMENT_TERMS_DAYS, type InvoiceInput } from "./invoice";
import type { QuoteStatus } from "./quote-status";

export function canConvertToInvoice(quoteStatus: QuoteStatus): boolean {
  return quoteStatus === "accepted";
}

export type QuoteForInvoice = {
  id: string;
  status: QuoteStatus;
  client_id: string;
  irpf_rate: number;
  notes: string | null;
  lines: readonly StoredDocumentLine[];
};

export type InvoiceDraftFromQuote = InvoiceInput & { quote_id: string };

export type QuoteToInvoiceResult =
  | { ok: true; draft: InvoiceDraftFromQuote }
  | { ok: false; error: "quote_not_accepted" };

function storedVatRate(value: number): VatRate {
  if (!isVatRate(value)) {
    throw new RangeError(`quoteToInvoiceDraft: tipo de IVA guardado no válido: ${value}`);
  }
  return value;
}

export function quoteToInvoiceDraft(quote: QuoteForInvoice): QuoteToInvoiceResult {
  if (!canConvertToInvoice(quote.status)) {
    return { ok: false, error: "quote_not_accepted" };
  }

  const lines = [...quote.lines]
    .sort((a, b) => a.position - b.position)
    .map((line) => ({
      description: line.description,
      quantity_hundredths: numericToHundredths(line.quantity),
      unit_price_cents: numericToHundredths(line.unit_price),
      vat_rate: storedVatRate(line.vat_rate),
    }));

  return {
    ok: true,
    draft: {
      quote_id: quote.id,
      client_id: quote.client_id,
      payment_terms_days: DEFAULT_PAYMENT_TERMS_DAYS,
      irpf_rate: numericToHundredths(quote.irpf_rate),
      notes: quote.notes,
      lines,
    },
  };
}
