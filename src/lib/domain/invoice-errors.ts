import { DOCUMENT_LINES_MAX, DOCUMENT_LINES_MIN } from "./document-lines";

// Códigos que lanzan save_invoice(), issue_invoice(), mark_invoice_paid() y los triggers de
// bloqueo (migración de facturas), siempre como P0001 con el código en el mensaje.
export const INVOICE_DB_ERROR_CODES = [
  "not_authenticated",
  "invoice_lines_required",
  "quote_not_accepted",
  "quote_already_invoiced",
  "invoice_not_editable",
  "invoice_not_found",
  "invoice_not_draft",
  "business_profile_required",
  "invoice_not_issued",
  "invoice_locked",
  "invoice_invalid_transition",
  "invoice_insert_not_draft",
] as const;
export type InvoiceDbErrorCode = (typeof INVOICE_DB_ERROR_CODES)[number];

export const RAISE_EXCEPTION_CODE = "P0001";
const UNIQUE_VIOLATION_CODE = "23505";
const FOREIGN_KEY_VIOLATION_CODE = "23503";
const QUOTE_UNIQUE_CONSTRAINT = "invoices_quote_id_key";
const CLIENT_FOREIGN_KEY = "invoices_client_id_user_id_fkey";

export const INVOICE_ERROR_MESSAGES = {
  lines_required: `La factura debe tener entre ${DOCUMENT_LINES_MIN} y ${DOCUMENT_LINES_MAX} líneas.`,
  quote_not_accepted: "Solo se pueden facturar los presupuestos aceptados.",
  quote_already_invoiced: "Este presupuesto ya tiene factura.",
  not_editable: "Esta factura ya está emitida y no se puede editar.",
  not_found: "Factura no encontrada.",
  not_draft: "Esta factura ya está emitida.",
  business_profile_required: "Completa los datos de tu empresa antes de emitir.",
  not_issued: "Solo se pueden marcar como cobradas las facturas emitidas.",
  locked: "Las facturas emitidas o cobradas no se pueden modificar ni borrar.",
  invalid_transition: "Ese cambio de estado no está permitido.",
  invalid_client: "Selecciona un cliente válido.",
} as const;

export type InvoiceUserErrorKind = keyof typeof INVOICE_ERROR_MESSAGES;
export type InvoiceErrorKind = InvoiceUserErrorKind | "not_authenticated" | "unknown";

const KIND_BY_DB_CODE: Record<InvoiceDbErrorCode, InvoiceErrorKind> = {
  not_authenticated: "not_authenticated",
  invoice_lines_required: "lines_required",
  quote_not_accepted: "quote_not_accepted",
  quote_already_invoiced: "quote_already_invoiced",
  invoice_not_editable: "not_editable",
  invoice_not_found: "not_found",
  invoice_not_draft: "not_draft",
  business_profile_required: "business_profile_required",
  invoice_not_issued: "not_issued",
  invoice_locked: "locked",
  invoice_invalid_transition: "invalid_transition",
  invoice_insert_not_draft: "unknown",
};

export type DatabaseErrorLike = {
  code: string;
  message: string;
};

export function isInvoiceDbErrorCode(value: string): value is InvoiceDbErrorCode {
  return (INVOICE_DB_ERROR_CODES as readonly string[]).includes(value);
}

export function isOwnInvoiceError(error: DatabaseErrorLike): boolean {
  return error.code === RAISE_EXCEPTION_CODE && isInvoiceDbErrorCode(error.message);
}

export function classifyInvoiceError(error: DatabaseErrorLike): InvoiceErrorKind {
  if (error.code === RAISE_EXCEPTION_CODE) {
    return isInvoiceDbErrorCode(error.message) ? KIND_BY_DB_CODE[error.message] : "unknown";
  }
  if (error.code === UNIQUE_VIOLATION_CODE && error.message.includes(QUOTE_UNIQUE_CONSTRAINT)) {
    return "quote_already_invoiced";
  }
  if (error.code === FOREIGN_KEY_VIOLATION_CODE && error.message.includes(CLIENT_FOREIGN_KEY)) {
    return "invalid_client";
  }
  return "unknown";
}
