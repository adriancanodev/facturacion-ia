import { z } from "zod";

import { addDaysToIsoDate } from "./date";
import {
  DOCUMENT_LINES_MAX,
  addAmountRangeIssues,
  canCheckAmountRange,
  documentLinesField,
  formDataToDocumentLines,
  irpfRateField,
  notesField,
  textOrUndefined,
  type DocumentMessages,
  type RawDocumentLine,
} from "./document-lines";

export const PAYMENT_TERMS_MIN = 0;
export const PAYMENT_TERMS_MAX = 120;
export const DEFAULT_PAYMENT_TERMS_DAYS = 30;

export const INVOICE_MESSAGES: DocumentMessages = {
  tooManyLines: `Una factura puede tener como máximo ${DOCUMENT_LINES_MAX} líneas.`,
  totalTooLarge: "El total de la factura es demasiado grande.",
};

const PAYMENT_TERMS_MESSAGES = {
  required: "Indica el plazo de pago en días.",
  invalid: "El plazo de pago debe ser un número de días, por ejemplo 30.",
  decimal: "El plazo de pago debe ser un número entero de días, sin decimales.",
  negative: "El plazo de pago no puede ser negativo.",
  tooLarge: `El plazo de pago no puede superar los ${PAYMENT_TERMS_MAX} días.`,
} as const;

const DIGITS = /^\d+$/;
const DECIMAL_NUMBER = /^-?\d+[.,]\d+$/;

type PaymentTermsResult =
  | { ok: true; value: number }
  | { ok: false; error: keyof typeof PAYMENT_TERMS_MESSAGES };

function parsePaymentTerms(rawText: string): PaymentTermsResult {
  const text = rawText.trim();
  if (text === "") return { ok: false, error: "required" };
  if (DECIMAL_NUMBER.test(text)) return { ok: false, error: "decimal" };
  if (text.startsWith("-") && DIGITS.test(text.slice(1))) return { ok: false, error: "negative" };
  if (!DIGITS.test(text)) return { ok: false, error: "invalid" };

  const days = Number(text);
  if (days > PAYMENT_TERMS_MAX) return { ok: false, error: "tooLarge" };
  return { ok: true, value: days };
}

export const paymentTermsDaysField = z
  .string({ error: PAYMENT_TERMS_MESSAGES.required })
  .transform((text, ctx) => {
    const result = parsePaymentTerms(text);
    if (!result.ok) {
      ctx.issues.push({ code: "custom", message: PAYMENT_TERMS_MESSAGES[result.error], input: text });
      return z.NEVER;
    }
    return result.value;
  });

export const invoiceInputSchema = z
  .object({
    client_id: z.uuid({ error: "Elige un cliente." }),

    payment_terms_days: paymentTermsDaysField,

    irpf_rate: irpfRateField,

    notes: notesField,

    lines: documentLinesField(INVOICE_MESSAGES),
  })
  .superRefine((invoice, ctx) => addAmountRangeIssues(invoice, ctx, INVOICE_MESSAGES), {
    when: canCheckAmountRange,
  });

export type InvoiceFormInput = z.input<typeof invoiceInputSchema>;
export type InvoiceInput = z.output<typeof invoiceInputSchema>;

export type InvoiceFormData = {
  client_id?: string;
  payment_terms_days?: string;
  irpf_rate?: string;
  notes?: string;
  lines: RawDocumentLine[];
};

export function invoiceFormDataToInput(formData: FormData): InvoiceFormData {
  return {
    client_id: textOrUndefined(formData.get("client_id")),
    payment_terms_days: textOrUndefined(formData.get("payment_terms_days")),
    irpf_rate: textOrUndefined(formData.get("irpf_rate")),
    notes: textOrUndefined(formData.get("notes")),
    lines: formDataToDocumentLines(formData),
  };
}

export function dueDateFromTerms(issueDate: string, paymentTermsDays: number): string {
  if (
    !Number.isInteger(paymentTermsDays) ||
    paymentTermsDays < PAYMENT_TERMS_MIN ||
    paymentTermsDays > PAYMENT_TERMS_MAX
  ) {
    throw new RangeError(
      `dueDateFromTerms: el plazo debe ser un entero entre ${PAYMENT_TERMS_MIN} y ${PAYMENT_TERMS_MAX}: ${paymentTermsDays}`,
    );
  }
  return addDaysToIsoDate(issueDate, paymentTermsDays);
}

export function dueDateHintFromTermsText(issueDate: string, rawTerms: string): string | null {
  const terms = paymentTermsDaysField.safeParse(rawTerms);
  if (!terms.success) return null;
  return dueDateFromTerms(issueDate, terms.data);
}
