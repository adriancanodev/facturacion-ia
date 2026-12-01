import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { InvoiceActions } from "@/components/invoices/invoice-actions";
import { InvoiceStatusBadge } from "@/components/invoices/invoice-status-badge";
import { ShareInvoiceButton } from "@/components/invoices/share-invoice-button";
import { requireUser } from "@/lib/auth/session";
import { BUSINESS_TIME_ZONE, formatIsoDate, isoDateInTimeZone } from "@/lib/domain/date";
import { hundredthsToCompactText, numericToHundredths } from "@/lib/domain/document-form";
import { buildDocumentSummary, type DocumentSummary } from "@/lib/domain/document-summary";
import { formatPaymentTermsDays, invoiceClientForDisplay } from "@/lib/domain/invoice-client";
import { invoicePdfFileName, invoicePdfTitle } from "@/lib/domain/invoice-pdf";
import { buildInvoiceShareLabels } from "@/lib/domain/invoice-share";
import {
  invoiceDisplayStatus,
  isInvoiceDeletable,
  isInvoiceEditable,
  nextInvoiceStatuses,
  parseInvoiceStatus,
} from "@/lib/domain/invoice-status";
import {
  buildInvoiceWhatsAppMessage,
  buildWhatsAppUrl,
  type InvoiceWhatsAppMessageInput,
} from "@/lib/domain/invoice-whatsapp";
import { formatCents } from "@/lib/domain/money";
import {
  deleteInvoiceAction,
  issueInvoiceAction,
  markInvoicePaidAction,
} from "@/lib/invoices/actions";
import type { Tables } from "@/types/database";

const invoiceIdSchema = z.uuid();

type InvoiceLineRow = Pick<
  Tables<"invoice_lines">,
  "id" | "description" | "quantity" | "unit_price" | "vat_rate" | "base"
>;

const editLinkClassName =
  "inline-flex h-11 items-center justify-center rounded-full border border-zinc-300 px-5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100";

const headerButtonWidthClassName = "w-full sm:w-auto";

const linkClassName =
  "font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-50 dark:hover:text-zinc-300 dark:focus-visible:outline-zinc-100";

export default function InvoiceDetailPage({ params }: PageProps<"/facturas/[id]">) {
  return (
    <div className="flex flex-col gap-6">
      <p>
        <Link href="/facturas" className={linkClassName}>
          Volver a facturas
        </Link>
      </p>
      <Suspense fallback={<InvoiceDetailSkeleton />}>
        <InvoiceDetail params={params} />
      </Suspense>
    </div>
  );
}

function buildWhatsAppShare(
  invoiceId: string,
  invoiceNumber: string,
  messageInput: InvoiceWhatsAppMessageInput,
) {
  const message = buildInvoiceWhatsAppMessage(messageInput);
  const labels = buildInvoiceShareLabels(invoiceNumber, messageInput.isOverdue);
  return {
    whatsAppHref: buildWhatsAppUrl(message),
    linkText: labels.linkText,
    ariaLabel: labels.linkAriaLabel,
    shareText: labels.shareText,
    shareAriaLabel: labels.shareAriaLabel,
    pdfUrl: `/facturas/${invoiceId}/pdf`,
    fileName: invoicePdfFileName(invoiceNumber),
    title: invoicePdfTitle(invoiceNumber),
    message,
  };
}

async function InvoiceDetail({ params }: { params: PageProps<"/facturas/[id]">["params"] }) {
  const { supabase } = await requireUser();
  const { id } = await params;

  const invoiceId = invoiceIdSchema.safeParse(id);
  if (!invoiceId.success) notFound();

  const [invoiceResult, linesResult] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "id, number, status, issue_date, due_date, payment_terms_days, quote_id, notes, irpf_rate, subtotal, vat_total, irpf_total, total, client_snapshot, clients(name, tax_id), quotes(number)",
      )
      .eq("id", invoiceId.data)
      .maybeSingle(),
    supabase
      .from("invoice_lines")
      .select("id, description, quantity, unit_price, vat_rate, base")
      .eq("invoice_id", invoiceId.data)
      .order("position"),
  ]);

  if (invoiceResult.error || linesResult.error) {
    console.error("InvoiceDetail: select falló", {
      code: invoiceResult.error?.code ?? linesResult.error?.code,
    });
    return (
      <p
        role="alert"
        className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        No hemos podido cargar la factura. Recarga la página en unos segundos.
      </p>
    );
  }

  const invoice = invoiceResult.data;
  if (!invoice) notFound();

  const lines = linesResult.data;
  const summary = buildDocumentSummary(invoice, lines);
  const status = parseInvoiceStatus(invoice.status);
  // "Hoy" en hora de Madrid, igual que la fecha de emisión que pone issue_invoice().
  const today = isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
  const displayStatus = invoiceDisplayStatus(status, invoice.due_date, today);
  const client = invoiceClientForDisplay(status, invoice.client_snapshot, invoice.clients);
  const isInvoiceOverdue = displayStatus === "overdue";

  const whatsAppShare =
    status === "issued" && invoice.number !== null && invoice.due_date !== null && client
      ? buildWhatsAppShare(invoice.id, invoice.number, {
          invoiceNumber: invoice.number,
          clientName: client.name,
          formattedTotal: formatCents(summary.total),
          formattedDueDate: formatIsoDate(invoice.due_date),
          isOverdue: isInvoiceOverdue,
        })
      : null;

  const next = nextInvoiceStatuses(status);
  const issueAction = next.includes("issued") ? issueInvoiceAction.bind(null, invoice.id) : null;
  const markPaidAction = next.includes("paid")
    ? markInvoicePaidAction.bind(null, invoice.id)
    : null;
  const deleteAction = isInvoiceDeletable(status)
    ? deleteInvoiceAction.bind(null, invoice.id)
    : null;

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {invoice.number === null ? "Factura en borrador" : `Factura ${invoice.number}`}
          </h1>
          <InvoiceStatusBadge status={displayStatus} />
          {isInvoiceEditable(status) && (
            <Link
              href={`/facturas/${invoice.id}/editar`}
              aria-label={
                client
                  ? `Editar el borrador de factura para ${client.name}`
                  : "Editar el borrador de factura"
              }
              className={`${editLinkClassName} ${headerButtonWidthClassName} sm:ml-auto`}
            >
              Editar
            </Link>
          )}
          {/* <a> y no <Link>: es un archivo, no una página (sin prefetch ni router). */}
          {invoice.number !== null && (status === "issued" || status === "paid") && (
            <a
              href={`/facturas/${invoice.id}/pdf`}
              download
              aria-label={`Descargar el PDF de la factura ${invoice.number}`}
              className={`${editLinkClassName} ${headerButtonWidthClassName} sm:ml-auto`}
            >
              Descargar PDF
            </a>
          )}
          {whatsAppShare && (
            <ShareInvoiceButton
              {...whatsAppShare}
              className={`${editLinkClassName} ${headerButtonWidthClassName}`}
            />
          )}
        </div>

        <dl className="grid grid-cols-1 gap-4 rounded-lg border border-zinc-200 bg-white p-4 text-sm sm:grid-cols-2 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-col gap-0.5">
            <dt className="text-zinc-600 dark:text-zinc-400">Cliente</dt>
            <dd className="break-words font-medium text-zinc-900 dark:text-zinc-50">
              {client?.name ?? "—"}
            </dd>
            {client?.taxId && (
              <dd className="text-zinc-700 dark:text-zinc-300">
                <span className="sr-only">NIF/CIF: </span>
                {client.taxId}
              </dd>
            )}
          </div>

          {invoice.issue_date && (
            <div className="flex flex-col gap-0.5">
              <dt className="text-zinc-600 dark:text-zinc-400">Fecha de emisión</dt>
              <dd className="text-zinc-900 dark:text-zinc-50">
                {formatIsoDate(invoice.issue_date)}
              </dd>
            </div>
          )}

          {invoice.due_date && (
            <div className="flex flex-col gap-0.5">
              <dt className="text-zinc-600 dark:text-zinc-400">Vencimiento</dt>
              <dd className="text-zinc-900 dark:text-zinc-50">{formatIsoDate(invoice.due_date)}</dd>
            </div>
          )}

          {status === "draft" && (
            <div className="flex flex-col gap-0.5">
              <dt className="text-zinc-600 dark:text-zinc-400">Plazo de pago</dt>
              <dd className="text-zinc-900 dark:text-zinc-50">
                {formatPaymentTermsDays(invoice.payment_terms_days)}
              </dd>
              <dd className="text-zinc-700 dark:text-zinc-300">
                El número y las fechas de emisión y vencimiento se asignan al emitir.
              </dd>
            </div>
          )}

          {invoice.quote_id && (
            <div className="flex flex-col gap-0.5">
              <dt className="text-zinc-600 dark:text-zinc-400">Presupuesto de origen</dt>
              <dd>
                <Link href={`/presupuestos/${invoice.quote_id}`} className={linkClassName}>
                  {invoice.quotes?.number
                    ? `Presupuesto ${invoice.quotes.number}`
                    : "Ver el presupuesto"}
                </Link>
              </dd>
            </div>
          )}

          {invoice.notes && (
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <dt className="text-zinc-600 dark:text-zinc-400">Notas</dt>
              <dd className="break-words whitespace-pre-line text-zinc-900 dark:text-zinc-50">
                {invoice.notes}
              </dd>
            </div>
          )}
        </dl>
      </header>

      <InvoiceActions
        key={status}
        invoiceNumber={invoice.number}
        issueAction={issueAction}
        markPaidAction={markPaidAction}
        deleteAction={deleteAction}
      />

      <InvoiceLines lines={lines} />

      <InvoiceSummaryList summary={summary} />
    </article>
  );
}

function InvoiceLines({ lines }: { lines: readonly InvoiceLineRow[] }) {
  const rows = lines.map((line) => ({
    id: line.id,
    description: line.description,
    quantity: hundredthsToCompactText(numericToHundredths(line.quantity)),
    unitPrice: formatCents(numericToHundredths(line.unit_price)),
    vatRate: `${line.vat_rate} %`,
    base: formatCents(numericToHundredths(line.base)),
  }));

  return (
    <section aria-labelledby="invoice-lines-heading" className="flex flex-col gap-3">
      <h2
        id="invoice-lines-heading"
        className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
      >
        Líneas
      </h2>

      {rows.length === 0 ? (
        <p className="text-zinc-700 dark:text-zinc-300">Esta factura no tiene líneas.</p>
      ) : (
        <>
          {/* Móvil: tarjetas apiladas, legibles desde 360 px. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((line) => (
              <li
                key={line.id}
                className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900"
              >
                <p className="break-words whitespace-pre-line text-zinc-900 dark:text-zinc-50">
                  {line.description}
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-zinc-700 dark:text-zinc-300">
                  <dt>Cantidad</dt>
                  <dd className="text-right tabular-nums">{line.quantity}</dd>
                  <dt>Precio unitario</dt>
                  <dd className="text-right tabular-nums">{line.unitPrice}</dd>
                  <dt>IVA</dt>
                  <dd className="text-right tabular-nums">{line.vatRate}</dd>
                  <dt className="font-medium text-zinc-900 dark:text-zinc-50">Importe</dt>
                  <dd className="text-right font-medium text-zinc-900 tabular-nums dark:text-zinc-50">
                    {line.base}
                  </dd>
                </dl>
              </li>
            ))}
          </ul>

          {/* Escritorio: tabla. */}
          <div className="hidden overflow-x-auto rounded-lg border border-zinc-200 bg-white md:block dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Líneas de la factura</caption>
              <thead className="border-b border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Descripción
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Cantidad
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Precio unitario
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    IVA
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Importe
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 text-zinc-900 dark:divide-zinc-800 dark:text-zinc-100">
                {rows.map((line) => (
                  <tr key={line.id}>
                    <td className="px-4 py-3 break-words whitespace-pre-line">
                      {line.description}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                      {line.quantity}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                      {line.unitPrice}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                      {line.vatRate}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                      {line.base}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function InvoiceSummaryList({ summary }: { summary: DocumentSummary }) {
  return (
    <section
      aria-labelledby="invoice-summary-heading"
      className="flex flex-col gap-3 md:items-end"
    >
      <h2
        id="invoice-summary-heading"
        className="text-lg font-semibold text-zinc-900 md:sr-only dark:text-zinc-50"
      >
        Resumen
      </h2>
      <dl className="grid w-full grid-cols-[1fr_auto] gap-x-6 gap-y-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm text-zinc-700 md:max-w-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
        <SummaryRow label="Base imponible" value={formatCents(summary.subtotal)} />

        {summary.vatBreakdown ? (
          summary.vatBreakdown.map((entry) => (
            <SummaryRow
              key={entry.vat_rate}
              label={`IVA ${entry.vat_rate} % (sobre ${formatCents(entry.base)})`}
              value={formatCents(entry.vat)}
            />
          ))
        ) : (
          <SummaryRow label="IVA" value={formatCents(summary.vatTotal)} />
        )}

        {summary.irpfRateHundredths > 0 && (
          <SummaryRow
            label={`IRPF ${hundredthsToCompactText(summary.irpfRateHundredths)} %`}
            value={`-${formatCents(summary.irpfTotal)}`}
          />
        )}

        <dt className="border-t border-zinc-200 pt-2 text-base font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-50">
          Total
        </dt>
        <dd className="border-t border-zinc-200 pt-2 text-right text-base font-semibold text-zinc-900 tabular-nums dark:border-zinc-800 dark:text-zinc-50">
          {formatCents(summary.total)}
        </dd>
      </dl>
    </section>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </>
  );
}

function InvoiceDetailSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <span className="sr-only">Cargando la factura…</span>
      <div
        aria-hidden="true"
        className="h-8 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800"
      />
      <div
        aria-hidden="true"
        className="h-32 w-full animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800"
      />
      <div
        aria-hidden="true"
        className="h-48 w-full animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800"
      />
    </div>
  );
}
