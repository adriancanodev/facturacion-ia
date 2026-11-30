"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { requireUser, type AuthenticatedContext } from "@/lib/auth/session";
import type { ValidationIssue } from "@/lib/domain/document-form";
import { computeDocumentTotals } from "@/lib/domain/document-totals";
import {
  invoiceFormDataToInput,
  invoiceInputSchema,
  type InvoiceInput,
} from "@/lib/domain/invoice";
import {
  INVOICE_ERROR_MESSAGES,
  classifyInvoiceError,
  isOwnInvoiceError,
} from "@/lib/domain/invoice-errors";
import {
  groupInvoiceIssues,
  invoiceFormDataToValues,
  type InvoiceFieldErrors,
  type InvoiceFormValues,
} from "@/lib/domain/invoice-form";
import { quoteToInvoiceDraft, validateInvoiceDraft } from "@/lib/domain/invoice-from-quote";
import { isInvoiceDeletable, isInvoiceStatus } from "@/lib/domain/invoice-status";
import { toDecimalString } from "@/lib/domain/money";
import { isQuoteStatus } from "@/lib/domain/quote-status";
import type { InvoiceActionState, InvoiceFormState } from "@/lib/invoices/types";
import type { Database } from "@/types/database";

type ServerSupabase = AuthenticatedContext["supabase"];

const INVOICES_PATH = "/facturas";
const QUOTES_PATH = "/presupuestos";

const QUOTE_NOT_FOUND_MESSAGE = "Presupuesto no encontrado.";
const INVALID_QUOTE_DATA_MESSAGE =
  "Este presupuesto tiene datos no válidos (sin líneas, con más de 100 o con descripciones vacías) y no se puede facturar.";
const CONCURRENT_CHANGE_MESSAGE = "La factura ha cambiado mientras tanto. Recarga la página.";
const GENERIC_SAVE_ERROR =
  "No hemos podido guardar la factura. Inténtalo de nuevo en unos segundos.";
const GENERIC_ACTION_ERROR =
  "No hemos podido completar la operación. Inténtalo de nuevo en unos segundos.";

const documentIdSchema = z.uuid();

type SaveInvoiceGeneratedArgs = Database["public"]["Functions"]["save_invoice"]["Args"];

type SaveInvoiceArgs = {
  p_invoice_id: string | null;
  p_client_id: string;
  p_quote_id: string | null;
  p_payment_terms_days: number;
  p_irpf_rate: string;
  p_notes: string | null;
  p_subtotal: string;
  p_vat_total: string;
  p_irpf_total: string;
  p_total: string;
  p_lines: Array<{
    position: number;
    description: string;
    quantity: string;
    unit_price: string;
    vat_rate: number;
    base: string;
  }>;
};

function buildSaveInvoiceArgs(
  invoiceId: string | null,
  quoteId: string | null,
  input: InvoiceInput,
): SaveInvoiceArgs {
  const totals = computeDocumentTotals(input.lines, input.irpf_rate);

  return {
    p_invoice_id: invoiceId,
    p_client_id: input.client_id,
    p_quote_id: quoteId,
    p_payment_terms_days: input.payment_terms_days,
    p_irpf_rate: toDecimalString(input.irpf_rate),
    p_notes: input.notes,
    p_subtotal: toDecimalString(totals.subtotal),
    p_vat_total: toDecimalString(totals.vat_total),
    p_irpf_total: toDecimalString(totals.irpf_total),
    p_total: toDecimalString(totals.total),
    p_lines: totals.lines.map((line, position) => ({
      position,
      description: line.description,
      quantity: toDecimalString(line.quantity_hundredths),
      unit_price: toDecimalString(line.unit_price_cents),
      vat_rate: line.vat_rate,
      base: toDecimalString(line.base),
    })),
  };
}

async function callSaveInvoice(supabase: ServerSupabase, args: SaveInvoiceArgs) {
  return supabase.rpc("save_invoice", args as unknown as SaveInvoiceGeneratedArgs);
}

function logDatabaseError(context: string, error: PostgrestError): void {
  console.error(
    context,
    isOwnInvoiceError(error) ? { code: error.code, message: error.message } : { code: error.code },
  );
}

function userMessageFor(error: PostgrestError, context: string, fallback: string): string {
  const kind = classifyInvoiceError(error);
  if (kind === "not_authenticated") redirect("/");
  if (kind === "unknown") {
    logDatabaseError(context, error);
    return fallback;
  }
  return INVOICE_ERROR_MESSAGES[kind];
}

function formErrorState(message: string, values: InvoiceFormValues): InvoiceFormState {
  return {
    fieldErrors: {},
    lineErrors: values.lines.map(() => ({})),
    formError: message,
    values,
  };
}

function fieldErrorState(
  fieldErrors: InvoiceFieldErrors,
  values: InvoiceFormValues,
): InvoiceFormState {
  return {
    fieldErrors,
    lineErrors: values.lines.map(() => ({})),
    formError: null,
    values,
  };
}

function validationErrorState(
  issues: readonly ValidationIssue[],
  values: InvoiceFormValues,
): InvoiceFormState {
  const { fieldErrors, lineErrors, formErrors } = groupInvoiceIssues(issues, values.lines.length);
  return { fieldErrors, lineErrors, formError: formErrors[0] ?? null, values };
}

function saveErrorState(
  error: PostgrestError,
  values: InvoiceFormValues,
  context: string,
): InvoiceFormState {
  const kind = classifyInvoiceError(error);
  if (kind === "invalid_client") {
    return fieldErrorState({ client_id: [INVOICE_ERROR_MESSAGES.invalid_client] }, values);
  }
  if (kind === "lines_required") {
    return fieldErrorState({ lines: [INVOICE_ERROR_MESSAGES.lines_required] }, values);
  }
  return formErrorState(userMessageFor(error, context, GENERIC_SAVE_ERROR), values);
}

async function saveInvoiceFromForm(
  supabase: ServerSupabase,
  invoiceId: string | null,
  formData: FormData,
  context: string,
): Promise<{ ok: true; id: string } | { ok: false; state: InvoiceFormState }> {
  const rawInput = invoiceFormDataToInput(formData);
  const values = invoiceFormDataToValues(rawInput);

  const parsed = invoiceInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, state: validationErrorState(parsed.error.issues, values) };
  }

  const { data, error } = await callSaveInvoice(
    supabase,
    buildSaveInvoiceArgs(invoiceId, null, parsed.data),
  );
  if (error) {
    return { ok: false, state: saveErrorState(error, values, context) };
  }

  return { ok: true, id: data };
}

export async function createInvoiceAction(
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const { supabase } = await requireUser();

  const result = await saveInvoiceFromForm(
    supabase,
    null,
    formData,
    "createInvoiceAction: save_invoice falló",
  );
  if (!result.ok) return result.state;

  revalidatePath(INVOICES_PATH, "layout");
  redirect(`${INVOICES_PATH}/${result.id}`);
}

export async function updateInvoiceAction(
  invoiceId: unknown,
  _prevState: InvoiceFormState,
  formData: FormData,
): Promise<InvoiceFormState> {
  const { supabase } = await requireUser();

  const id = documentIdSchema.safeParse(invoiceId);
  if (!id.success) {
    return formErrorState(
      INVOICE_ERROR_MESSAGES.not_found,
      invoiceFormDataToValues(invoiceFormDataToInput(formData)),
    );
  }

  const result = await saveInvoiceFromForm(
    supabase,
    id.data,
    formData,
    "updateInvoiceAction: save_invoice falló",
  );
  if (!result.ok) return result.state;

  revalidatePath(INVOICES_PATH, "layout");
  redirect(`${INVOICES_PATH}/${result.id}`);
}

function actionError(error: string): InvoiceActionState {
  return { error };
}

export async function createInvoiceFromQuoteAction(
  quoteId: unknown,
  _prevState: InvoiceActionState,
  _formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireUser();

  const id = documentIdSchema.safeParse(quoteId);
  if (!id.success) return actionError(QUOTE_NOT_FOUND_MESSAGE);

  const context = "createInvoiceFromQuoteAction";
  const { data: quote, error: readError } = await supabase
    .from("quotes")
    .select(
      "id, status, client_id, irpf_rate, notes, quote_lines (position, description, quantity, unit_price, vat_rate)",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (readError) {
    logDatabaseError(`${context}: lectura falló`, readError);
    return actionError(GENERIC_ACTION_ERROR);
  }
  if (!quote) return actionError(QUOTE_NOT_FOUND_MESSAGE);
  if (!isQuoteStatus(quote.status)) {
    console.error(context, { code: "unknown_status" });
    return actionError(GENERIC_ACTION_ERROR);
  }

  const conversion = quoteToInvoiceDraft({
    id: quote.id,
    status: quote.status,
    client_id: quote.client_id,
    irpf_rate: quote.irpf_rate,
    notes: quote.notes,
    lines: quote.quote_lines,
  });
  if (!conversion.ok) return actionError(INVOICE_ERROR_MESSAGES.quote_not_accepted);

  const validation = validateInvoiceDraft(conversion.draft);
  if (!validation.ok) return actionError(INVALID_QUOTE_DATA_MESSAGE);

  const { quote_id: sourceQuoteId, ...input } = validation.draft;
  const { data: invoiceId, error: saveError } = await callSaveInvoice(
    supabase,
    buildSaveInvoiceArgs(null, sourceQuoteId, input),
  );
  if (saveError) {
    return actionError(
      userMessageFor(saveError, `${context}: save_invoice falló`, GENERIC_SAVE_ERROR),
    );
  }

  revalidatePath(INVOICES_PATH, "layout");
  revalidatePath(QUOTES_PATH, "layout");
  redirect(`${INVOICES_PATH}/${invoiceId}`);
}

export async function issueInvoiceAction(
  invoiceId: unknown,
  _prevState: InvoiceActionState,
  _formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireUser();

  const id = documentIdSchema.safeParse(invoiceId);
  if (!id.success) return actionError(INVOICE_ERROR_MESSAGES.not_found);

  const { error } = await supabase.rpc("issue_invoice", { p_id: id.data });
  if (error) {
    return actionError(
      userMessageFor(error, "issueInvoiceAction: issue_invoice falló", GENERIC_ACTION_ERROR),
    );
  }

  revalidatePath(INVOICES_PATH, "layout");
  return { error: null };
}

export async function markInvoicePaidAction(
  invoiceId: unknown,
  _prevState: InvoiceActionState,
  _formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireUser();

  const id = documentIdSchema.safeParse(invoiceId);
  if (!id.success) return actionError(INVOICE_ERROR_MESSAGES.not_found);

  const { error } = await supabase.rpc("mark_invoice_paid", { p_id: id.data });
  if (error) {
    return actionError(
      userMessageFor(error, "markInvoicePaidAction: mark_invoice_paid falló", GENERIC_ACTION_ERROR),
    );
  }

  revalidatePath(INVOICES_PATH, "layout");
  return { error: null };
}

export async function deleteInvoiceAction(
  invoiceId: unknown,
  _prevState: InvoiceActionState,
  _formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireUser();

  const id = documentIdSchema.safeParse(invoiceId);
  if (!id.success) return actionError(INVOICE_ERROR_MESSAGES.not_found);

  const context = "deleteInvoiceAction";
  const { data: current, error: readError } = await supabase
    .from("invoices")
    .select("status")
    .eq("id", id.data)
    .maybeSingle();
  if (readError) {
    logDatabaseError(`${context}: lectura falló`, readError);
    return actionError(GENERIC_ACTION_ERROR);
  }
  if (!current) return actionError(INVOICE_ERROR_MESSAGES.not_found);
  if (!isInvoiceStatus(current.status)) {
    console.error(context, { code: "unknown_status" });
    return actionError(GENERIC_ACTION_ERROR);
  }
  if (!isInvoiceDeletable(current.status)) return actionError(INVOICE_ERROR_MESSAGES.locked);

  const { data, error } = await supabase
    .from("invoices")
    .delete()
    .eq("id", id.data)
    .eq("status", "draft")
    .select("id");
  if (error) {
    return actionError(userMessageFor(error, `${context}: delete falló`, GENERIC_ACTION_ERROR));
  }
  if (data.length === 0) return actionError(CONCURRENT_CHANGE_MESSAGE);

  revalidatePath(INVOICES_PATH, "layout");
  revalidatePath(QUOTES_PATH, "layout");
  redirect(INVOICES_PATH);
}
