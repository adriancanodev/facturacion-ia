import type { DocumentLineErrors } from "@/lib/domain/document-form";
import {
  emptyInvoiceFormValues,
  storedInvoiceToFormValues,
  type InvoiceFieldErrors,
  type InvoiceFormValues,
} from "@/lib/domain/invoice-form";
import type { Tables } from "@/types/database";

export type InvoiceFormState = {
  fieldErrors: InvoiceFieldErrors;
  lineErrors: DocumentLineErrors[];
  formError: string | null;
  values: InvoiceFormValues;
};

function stateFromValues(values: InvoiceFormValues): InvoiceFormState {
  return {
    fieldErrors: {},
    lineErrors: values.lines.map(() => ({})),
    formError: null,
    values,
  };
}

export const initialInvoiceFormState: InvoiceFormState = stateFromValues(emptyInvoiceFormValues());

export type EditableInvoiceRow = Pick<
  Tables<"invoices">,
  "client_id" | "payment_terms_days" | "irpf_rate" | "notes"
>;

export type EditableInvoiceLineRow = Pick<
  Tables<"invoice_lines">,
  "position" | "description" | "quantity" | "unit_price" | "vat_rate"
>;

export function invoiceFormStateFromRows(
  invoice: EditableInvoiceRow,
  lines: readonly EditableInvoiceLineRow[],
): InvoiceFormState {
  return stateFromValues(storedInvoiceToFormValues({ ...invoice, lines }));
}

export type InvoiceActionState = {
  error: string | null;
};

export const initialInvoiceActionState: InvoiceActionState = { error: null };
