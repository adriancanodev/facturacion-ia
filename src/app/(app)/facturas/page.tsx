import Link from "next/link";
import { Suspense } from "react";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import { requireUser } from "@/lib/auth/session";
import { BUSINESS_TIME_ZONE, formatIsoDate, isoDateInTimeZone } from "@/lib/domain/date";
import { numericToHundredths } from "@/lib/domain/document-form";
import { invoiceClientForDisplay } from "@/lib/domain/invoice-client";
import { invoiceDisplayStatus, parseInvoiceStatus } from "@/lib/domain/invoice-status";
import { formatCents } from "@/lib/domain/money";

const linkClassName =
  "font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-50 dark:hover:text-zinc-300 dark:focus-visible:outline-zinc-100";

const DRAFT_LABEL = "Borrador";

export default function InvoicesPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Facturas
        </h1>
        <Link
          href="/facturas/nuevo"
          className="inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100"
        >
          Nueva factura
        </Link>
      </div>

      <Suspense fallback={<InvoiceListSkeleton />}>
        <InvoiceList />
      </Suspense>
    </div>
  );
}

async function InvoiceList() {
  const { supabase } = await requireUser();

  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("id, number, status, issue_date, due_date, total, client_snapshot, clients(name, tax_id)")
    .order("issue_date", { ascending: false, nullsFirst: true })
    .order("number", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("InvoiceList: select falló", { code: error.code });
    return (
      <p
        role="alert"
        className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        No hemos podido cargar tus facturas. Recarga la página en unos segundos.
      </p>
    );
  }

  if (invoices.length === 0) return <NoInvoices />;

  // "Hoy" en hora de Madrid, igual que la fecha de emisión que pone issue_invoice().
  const today = isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);

  const rows = invoices.map((invoice) => {
    const status = parseInvoiceStatus(invoice.status);
    const clientName =
      invoiceClientForDisplay(status, invoice.client_snapshot, invoice.clients)?.name ?? "—";
    return {
      id: invoice.id,
      number: invoice.number,
      linkLabel:
        invoice.number === null
          ? `${DRAFT_LABEL} de factura para ${clientName}`
          : `Factura ${invoice.number}`,
      clientName,
      issueDate: invoice.issue_date ? formatIsoDate(invoice.issue_date) : null,
      dueDate: invoice.due_date ? formatIsoDate(invoice.due_date) : null,
      displayStatus: invoiceDisplayStatus(status, invoice.due_date, today),
      total: formatCents(numericToHundredths(invoice.total)),
    };
  });

  return (
    <>
      {/* Móvil: tarjetas apiladas, legibles desde 360 px. */}
      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((invoice) => (
          <li
            key={invoice.id}
            className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href={`/facturas/${invoice.id}`}
                aria-label={invoice.linkLabel}
                className={linkClassName}
              >
                {invoice.number ?? DRAFT_LABEL}
              </Link>
              <InvoiceStatusBadge status={invoice.displayStatus} />
            </div>
            <p className="break-words text-zinc-900 dark:text-zinc-50">{invoice.clientName}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-zinc-700 dark:text-zinc-300">
              <dt>Emisión</dt>
              <dd className="text-right tabular-nums">
                <OptionalDate value={invoice.issueDate} />
              </dd>
              <dt>Vencimiento</dt>
              <dd className="text-right tabular-nums">
                <OptionalDate value={invoice.dueDate} />
              </dd>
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
            Listado de facturas: primero los borradores y después de la más reciente a la más
            antigua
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
                Fecha de emisión
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Vencimiento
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
            {rows.map((invoice) => (
              <tr key={invoice.id}>
                <th scope="row" className="px-4 py-3 font-medium whitespace-nowrap">
                  <Link
                    href={`/facturas/${invoice.id}`}
                    aria-label={invoice.linkLabel}
                    className={linkClassName}
                  >
                    {invoice.number ?? DRAFT_LABEL}
                  </Link>
                </th>
                <td className="px-4 py-3 break-words">{invoice.clientName}</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <OptionalDate value={invoice.issueDate} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <OptionalDate value={invoice.dueDate} />
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                  {invoice.total}
                </td>
                <td className="px-4 py-3">
                  <InvoiceStatusBadge status={invoice.displayStatus} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function OptionalDate({ value }: { value: string | null }) {
  if (value !== null) return <>{value}</>;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin fecha hasta emitir</span>
    </>
  );
}

function NoInvoices() {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700">
      <p className="text-zinc-700 dark:text-zinc-300">Aún no tienes facturas.</p>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Cuando crees una, aparecerá aquí con su número, cliente, fechas, total y estado.
      </p>
      <p className="mt-2">
        <Link href="/facturas/nuevo" className={linkClassName}>
          Crea tu primera factura
        </Link>
      </p>
    </div>
  );
}

function InvoiceListSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">Cargando tus facturas…</span>
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          aria-hidden="true"
          className="h-16 w-full animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800"
        />
      ))}
    </div>
  );
}
