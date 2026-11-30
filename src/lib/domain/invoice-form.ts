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
import { DEFAULT_PAYMENT_TERMS_DAYS, type InvoiceFormData } from "./invoice";

export const INVOICE_HEADER_FIELDS = [
  "client_id",
  "payment_terms_days",
  "irpf_rate",
  "notes",
] as const;
export type InvoiceHeaderField = (typeof INVOICE_HEADER_FIELDS)[number];

export type InvoiceFormValues = Record<InvoiceHeaderField, string> & {
  lines: DocumentLineFormValues[];
};

export type InvoiceFieldErrors = DocumentFieldErrors<InvoiceHeaderField>;

export type InvoiceValidationErrors = DocumentValidationErrors<InvoiceHeaderField>;

export function emptyInvoiceFormValues(): InvoiceFormValues {
  return {
    client_id: "",
    payment_terms_days: String(DEFAULT_PAYMENT_TERMS_DAYS),
    irpf_rate: "0",
    notes: "",
    lines: [emptyDocumentLineValues()],
  };
}

export function invoiceFormDataToValues(data: InvoiceFormData): InvoiceFormValues {
  return {
    client_id: data.client_id ?? "",
    payment_terms_days: data.payment_terms_days ?? "",
    irpf_rate: data.irpf_rate ?? "",
    notes: data.notes ?? "",
    lines: rawLinesToFormValues(data.lines),
  };
}

export function groupInvoiceIssues(
  issues: readonly ValidationIssue[],
  lineCount: number,
): InvoiceValidationErrors {
  return groupDocumentIssues(issues, lineCount, INVOICE_HEADER_FIELDS);
}

export type StoredInvoice = {
  client_id: string;
  payment_terms_days: number;
  irpf_rate: number;
  notes: string | null;
  lines: readonly StoredDocumentLine[];
};

export function storedInvoiceToFormValues(invoice: StoredInvoice): InvoiceFormValues {
  return {
    client_id: invoice.client_id,
    payment_terms_days: String(invoice.payment_terms_days),
    irpf_rate: hundredthsToCompactText(numericToHundredths(invoice.irpf_rate)),
    notes: invoice.notes ?? "",
    lines: storedLinesToFormValues(invoice.lines),
  };
}
