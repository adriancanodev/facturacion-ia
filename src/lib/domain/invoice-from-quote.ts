import {
  hundredthsToCompactText,
  numericToHundredths,
  type StoredDocumentLine,
  type ValidationIssue,
} from "./document-form";
import { isVatRate, type VatRate } from "./document-totals";
import {
  DEFAULT_PAYMENT_TERMS_DAYS,
  invoiceInputSchema,
  type InvoiceFormData,
  type InvoiceInput,
} from "./invoice";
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

export type InvoiceDraftValidation =
  | { ok: true; draft: InvoiceDraftFromQuote }
  | { ok: false; issues: ValidationIssue[] };

function draftToFormData(draft: InvoiceDraftFromQuote): InvoiceFormData {
  return {
    client_id: draft.client_id,
    payment_terms_days: String(draft.payment_terms_days),
    irpf_rate: hundredthsToCompactText(draft.irpf_rate),
    notes: draft.notes ?? undefined,
    lines: draft.lines.map((line) => ({
      description: line.description,
      quantity: hundredthsToCompactText(line.quantity_hundredths),
      unit_price: hundredthsToCompactText(line.unit_price_cents),
      vat_rate: String(line.vat_rate),
    })),
  };
}

export function validateInvoiceDraft(draft: InvoiceDraftFromQuote): InvoiceDraftValidation {
  const parsed = invoiceInputSchema.safeParse(draftToFormData(draft));
  if (!parsed.success) return { ok: false, issues: parsed.error.issues };
  return { ok: true, draft: { ...parsed.data, quote_id: draft.quote_id } };
}
