import { z } from "zod";

import {
  DOCUMENT_LINES_MAX,
  addAmountRangeIssues,
  canCheckAmountRange,
  documentLinesField,
  emptyToNull,
  formDataToDocumentLines,
  hasIssuesIn,
  irpfRateField,
  notesField,
  textOrUndefined,
  type DocumentMessages,
  type RawDocumentLine,
} from "./document-lines";

const QUOTE_MESSAGES: DocumentMessages = {
  tooManyLines: `Un presupuesto puede tener como máximo ${DOCUMENT_LINES_MAX} líneas.`,
  totalTooLarge: "El total del presupuesto es demasiado grande.",
};

export const quoteInputSchema = z
  .object({
    client_id: z.uuid({ error: "Elige un cliente." }),

    issue_date: z.iso.date({ error: "La fecha de emisión no es válida." }),

    valid_until: z
      .string({ error: "La fecha de validez no es válida." })
      .trim()
      .optional()
      .transform(emptyToNull)
      .pipe(z.iso.date({ error: "La fecha de validez no es válida." }).nullable()),

    irpf_rate: irpfRateField,

    notes: notesField,

    lines: documentLinesField(QUOTE_MESSAGES),
  })
  .refine(
    (quote) => quote.valid_until === null || quote.valid_until >= quote.issue_date,
    {
      path: ["valid_until"],
      error: "La fecha de validez no puede ser anterior a la fecha de emisión.",
      when: (payload) => !hasIssuesIn(payload.issues, ["issue_date", "valid_until"]),
    },
  )
  .superRefine((quote, ctx) => addAmountRangeIssues(quote, ctx, QUOTE_MESSAGES), {
    when: canCheckAmountRange,
  });

export type QuoteFormInput = z.input<typeof quoteInputSchema>;
export type QuoteInput = z.output<typeof quoteInputSchema>;

export type QuoteFormData = {
  client_id?: string;
  issue_date?: string;
  valid_until?: string;
  irpf_rate?: string;
  notes?: string;
  lines: RawDocumentLine[];
};

export function quoteFormDataToInput(formData: FormData): QuoteFormData {
  return {
    client_id: textOrUndefined(formData.get("client_id")),
    issue_date: textOrUndefined(formData.get("issue_date")),
    valid_until: textOrUndefined(formData.get("valid_until")),
    irpf_rate: textOrUndefined(formData.get("irpf_rate")),
    notes: textOrUndefined(formData.get("notes")),
    lines: formDataToDocumentLines(formData),
  };
}
