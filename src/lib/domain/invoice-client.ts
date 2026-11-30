import { z } from "zod";
import { PAYMENT_TERMS_MAX, PAYMENT_TERMS_MIN } from "./invoice";
import type { InvoiceStatus } from "./invoice-status";

const clientSnapshotSchema = z.object({
  name: z.string().trim().min(1),
  tax_id: z.string(),
});

export type CurrentClient = {
  name: string;
  tax_id: string;
};

export type InvoiceClientDisplay = {
  name: string;
  taxId: string;
};

export function invoiceClientForDisplay(
  status: InvoiceStatus,
  clientSnapshot: unknown,
  currentClient: CurrentClient | null,
): InvoiceClientDisplay | null {
  if (status === "draft") {
    return currentClient ? { name: currentClient.name, taxId: currentClient.tax_id } : null;
  }

  const parsed = clientSnapshotSchema.safeParse(clientSnapshot);
  if (!parsed.success) {
    throw new Error("invoiceClientForDisplay: client_snapshot no válido en una factura emitida.");
  }
  return { name: parsed.data.name, taxId: parsed.data.tax_id };
}

export function formatPaymentTermsDays(days: number): string {
  if (!Number.isSafeInteger(days) || days < PAYMENT_TERMS_MIN || days > PAYMENT_TERMS_MAX) {
    throw new RangeError(`formatPaymentTermsDays: plazo no válido: ${days}`);
  }
  return days === 1 ? "1 día" : `${days} días`;
}
