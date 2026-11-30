import {
  emptyDocumentLineValues,
  groupDocumentIssues,
  hundredthsToCompactText,
  numericToHundredths,
  rawLinesToFormValues,
  storedLinesToFormValues,
  type DocumentFieldErrors,
  type DocumentLineFormValues,
  type DocumentValidationErrors,
  type StoredDocumentLine,
  type ValidationIssue,
} from "./document-form";
import type { QuoteFormData } from "./quote";

export const QUOTE_HEADER_FIELDS = [
  "client_id",
  "issue_date",
  "valid_until",
  "irpf_rate",
  "notes",
] as const;
export type QuoteHeaderField = (typeof QUOTE_HEADER_FIELDS)[number];

export type QuoteFormValues = Record<QuoteHeaderField, string> & {
  lines: DocumentLineFormValues[];
};

export type QuoteFieldErrors = DocumentFieldErrors<QuoteHeaderField>;

export type QuoteValidationErrors = DocumentValidationErrors<QuoteHeaderField>;

export function emptyQuoteFormValues(): QuoteFormValues {
  return {
    client_id: "",
    issue_date: "",
    valid_until: "",
    irpf_rate: "0",
    notes: "",
    lines: [emptyDocumentLineValues()],
  };
}

export function quoteFormDataToValues(data: QuoteFormData): QuoteFormValues {
  return {
    client_id: data.client_id ?? "",
    issue_date: data.issue_date ?? "",
    valid_until: data.valid_until ?? "",
    irpf_rate: data.irpf_rate ?? "",
    notes: data.notes ?? "",
    lines: rawLinesToFormValues(data.lines),
  };
}

export function groupQuoteIssues(
  issues: readonly ValidationIssue[],
  lineCount: number,
): QuoteValidationErrors {
  return groupDocumentIssues(issues, lineCount, QUOTE_HEADER_FIELDS);
}

export type StoredQuote = {
  client_id: string;
  issue_date: string;
  valid_until: string | null;
  irpf_rate: number;
  notes: string | null;
  lines: readonly StoredDocumentLine[];
};

export function storedQuoteToFormValues(quote: StoredQuote): QuoteFormValues {
  return {
    client_id: quote.client_id,
    issue_date: quote.issue_date,
    valid_until: quote.valid_until ?? "",
    irpf_rate: hundredthsToCompactText(numericToHundredths(quote.irpf_rate)),
    notes: quote.notes ?? "",
    lines: storedLinesToFormValues(quote.lines),
  };
}
