import {
  INVOICE_DISPLAY_STATUS_LABELS,
  type InvoiceDisplayStatus,
} from "@/lib/domain/invoice-status";

const STATUS_CLASS_NAMES: Record<InvoiceDisplayStatus, string> = {
  draft:
    "border-zinc-300 bg-zinc-100 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200",
  issued:
    "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200",
  paid: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  overdue:
    "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
};

/** Muestra el estado visible: "Vencida" no se guarda, se calcula con `invoiceDisplayStatus`. */
export function InvoiceStatusBadge({ status }: { status: InvoiceDisplayStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_CLASS_NAMES[status]}`}
    >
      {INVOICE_DISPLAY_STATUS_LABELS[status]}
    </span>
  );
}
