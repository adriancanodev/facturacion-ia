import { isValidIsoDate } from "./date";

export const INVOICE_STATUSES = ["draft", "issued", "paid"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Borrador",
  issued: "Emitida",
  paid: "Cobrada",
};

const ALLOWED_TRANSITIONS: Record<InvoiceStatus, readonly InvoiceStatus[]> = {
  draft: ["issued"],
  issued: ["paid"],
  paid: [],
};

export function isInvoiceStatus(value: string): value is InvoiceStatus {
  return (INVOICE_STATUSES as readonly string[]).includes(value);
}

export function parseInvoiceStatus(value: string): InvoiceStatus {
  if (!isInvoiceStatus(value)) {
    throw new Error(`parseInvoiceStatus: estado de factura no válido: ${JSON.stringify(value)}`);
  }
  return value;
}

export function canTransitionInvoice(from: InvoiceStatus, to: InvoiceStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function nextInvoiceStatuses(from: InvoiceStatus): readonly InvoiceStatus[] {
  return ALLOWED_TRANSITIONS[from];
}

export function isInvoiceEditable(status: InvoiceStatus): boolean {
  return status === "draft";
}

export function isInvoiceDeletable(status: InvoiceStatus): boolean {
  return status === "draft";
}

function assertIsoDate(value: string, name: string): void {
  if (!isValidIsoDate(value)) {
    throw new RangeError(`isOverdue: ${name} no es una fecha válida: ${JSON.stringify(value)}`);
  }
}

export function isOverdue(
  status: InvoiceStatus,
  dueDate: string | null,
  todayIso: string,
): boolean {
  if (status !== "issued" || dueDate === null) return false;
  assertIsoDate(dueDate, "la fecha de vencimiento");
  assertIsoDate(todayIso, "la fecha de hoy");
  return dueDate < todayIso;
}

export type InvoiceDisplayStatus = InvoiceStatus | "overdue";

export const INVOICE_DISPLAY_STATUS_LABELS: Record<InvoiceDisplayStatus, string> = {
  ...INVOICE_STATUS_LABELS,
  overdue: "Vencida",
};

export function invoiceDisplayStatus(
  status: InvoiceStatus,
  dueDate: string | null,
  todayIso: string,
): InvoiceDisplayStatus {
  return isOverdue(status, dueDate, todayIso) ? "overdue" : status;
}
