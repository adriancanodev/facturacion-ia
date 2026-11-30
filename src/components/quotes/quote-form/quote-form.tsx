"use client";

import { DocumentForm } from "@/components/documents/document-form/document-form";
import type { DocumentFormMessages } from "@/components/documents/document-form/types";
import { QUOTE_HEADER_FIELDS } from "@/lib/domain/quote-form";
import type { QuoteFormState } from "@/lib/quotes/types";
import {
  QUOTE_HEADER_FIELD_LABELS,
  QuoteHeaderFields,
  type QuoteClientOption,
} from "./quote-header-fields";

export type { QuoteClientOption } from "./quote-header-fields";

const QUOTE_FORM_MESSAGES: DocumentFormMessages = {
  totalTooLarge: "El total del presupuesto es demasiado grande.",
};

type QuoteFormAction = (
  prevState: QuoteFormState,
  formData: FormData,
) => Promise<QuoteFormState>;

type QuoteFormProps = {
  action: QuoteFormAction;
  initialState: QuoteFormState;
  clients: readonly QuoteClientOption[];
  submitLabel: string;
  cancelHref: string;
};

export function QuoteForm({ action, initialState, clients, submitLabel, cancelHref }: QuoteFormProps) {
  return (
    <DocumentForm
      action={action}
      initialState={initialState}
      headerFields={QUOTE_HEADER_FIELDS}
      headerFieldLabels={QUOTE_HEADER_FIELD_LABELS}
      messages={QUOTE_FORM_MESSAGES}
      submitLabel={submitLabel}
      cancelHref={cancelHref}
      renderHeader={(headerProps) => <QuoteHeaderFields {...headerProps} clients={clients} />}
    />
  );
}
