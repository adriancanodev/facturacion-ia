"use client";

import { DocumentForm } from "@/components/documents/document-form/document-form";
import type { DocumentFormMessages } from "@/components/documents/document-form/types";
import { INVOICE_MESSAGES } from "@/lib/domain/invoice";
import { INVOICE_HEADER_FIELDS } from "@/lib/domain/invoice-form";
import type { InvoiceFormState } from "@/lib/invoices/types";
import {
  INVOICE_HEADER_FIELD_LABELS,
  InvoiceHeaderFields,
  type InvoiceClientOption,
} from "./invoice-header-fields";

export type { InvoiceClientOption } from "./invoice-header-fields";

const INVOICE_FORM_MESSAGES: DocumentFormMessages = {
  totalTooLarge: INVOICE_MESSAGES.totalTooLarge,
};

type InvoiceFormAction = (
  prevState: InvoiceFormState,
  formData: FormData,
) => Promise<InvoiceFormState>;

type InvoiceFormProps = {
  action: InvoiceFormAction;
  initialState: InvoiceFormState;
  clients: readonly InvoiceClientOption[];
  today: string;
  submitLabel: string;
  cancelHref: string;
};

export function InvoiceForm({
  action,
  initialState,
  clients,
  today,
  submitLabel,
  cancelHref,
}: InvoiceFormProps) {
  return (
    <DocumentForm
      action={action}
      initialState={initialState}
      headerFields={INVOICE_HEADER_FIELDS}
      headerFieldLabels={INVOICE_HEADER_FIELD_LABELS}
      messages={INVOICE_FORM_MESSAGES}
      submitLabel={submitLabel}
      cancelHref={cancelHref}
      renderHeader={(headerProps) => (
        <InvoiceHeaderFields {...headerProps} clients={clients} today={today} />
      )}
    />
  );
}
