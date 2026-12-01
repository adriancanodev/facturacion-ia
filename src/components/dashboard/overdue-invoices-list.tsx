import Link from "next/link";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import type { DashboardOverdueInvoice } from "@/lib/domain/dashboard-summary";

const linkClassName =
  "font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-50 dark:hover:text-zinc-300 dark:focus-visible:outline-zinc-100";

type OverdueInvoicesListProps = {
  invoices: readonly DashboardOverdueInvoice[];
  showViewAll: boolean;
};

export function OverdueInvoicesList({ invoices, showViewAll }: OverdueInvoicesListProps) {
  return (
    <section aria-labelledby="overdue-invoices-heading" className="flex flex-col gap-3">
      <h2
        id="overdue-invoices-heading"
        className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
      >
        Facturas vencidas
      </h2>

      {/* Móvil: tarjetas apiladas, legibles desde 360 px. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {invoices.map((invoice) => (
          <li
            key={invoice.id}
            className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href={`/facturas/${invoice.id}`}
                aria-label={`Factura ${invoice.number}`}
                className={linkClassName}
              >
                {invoice.number}
              </Link>
              <InvoiceStatusBadge status="overdue" />
            </div>
            <p className="break-words text-zinc-900 dark:text-zinc-50">{invoice.clientName}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-zinc-700 dark:text-zinc-300">
              <dt>Venció el</dt>
              <dd className="text-right tabular-nums">{invoice.dueDate}</dd>
              <dt>Retraso</dt>
              <dd className="text-right tabular-nums">hace {invoice.daysOverdueLabel}</dd>
              <dt className="font-medium text-zinc-900 dark:text-zinc-50">Total</dt>
              <dd className="text-right font-medium text-zinc-900 tabular-nums dark:text-zinc-50">
                {invoice.total}
              </dd>
            </dl>
          </li>
        ))}
      </ul>

      {/* Escritorio: tabla. */}
      <div className="hidden overflow-x-auto rounded-lg border border-zinc-200 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Facturas vencidas: de la que venció hace más tiempo a la más reciente
          </caption>
          <thead className="border-b border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                Número
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Cliente
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Venció el
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Retraso
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Total
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Estado
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 text-zinc-900 dark:divide-zinc-800 dark:text-zinc-100">
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <th scope="row" className="px-4 py-3 font-medium whitespace-nowrap">
                  <Link
                    href={`/facturas/${invoice.id}`}
                    aria-label={`Factura ${invoice.number}`}
                    className={linkClassName}
                  >
                    {invoice.number}
                  </Link>
                </th>
                <td className="px-4 py-3 break-words">{invoice.clientName}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">{invoice.dueDate}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                  hace {invoice.daysOverdueLabel}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                  {invoice.total}
                </td>
                <td className="px-4 py-3">
                  <InvoiceStatusBadge status="overdue" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showViewAll ? (
        <p>
          <Link href="/facturas" className={`text-sm ${linkClassName}`}>
            Ver todas las facturas
          </Link>
        </p>
      ) : null}
    </section>
  );
}
