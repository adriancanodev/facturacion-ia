import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { InvoiceForm } from "@/components/invoices/invoice-form/invoice-form";
import { QuoteFormSkeleton } from "@/components/quotes/quote-form-skeleton";
import { requireUser } from "@/lib/auth/session";
import { BUSINESS_TIME_ZONE, isoDateInTimeZone } from "@/lib/domain/date";
import { isInvoiceEditable, parseInvoiceStatus } from "@/lib/domain/invoice-status";
import { updateInvoiceAction } from "@/lib/invoices/actions";
import { invoiceFormStateFromRows } from "@/lib/invoices/types";

const invoiceIdSchema = z.uuid();

const linkClassName =
  "font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-50 dark:hover:text-zinc-300 dark:focus-visible:outline-zinc-100";

export default function EditInvoicePage({ params }: PageProps<"/facturas/[id]/editar">) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Editar factura
      </h1>
      <Suspense fallback={<QuoteFormSkeleton label="Cargando la factura…" />}>
        <EditInvoiceEditor params={params} />
      </Suspense>
    </div>
  );
}

async function EditInvoiceEditor({
  params,
}: {
  params: PageProps<"/facturas/[id]/editar">["params"];
}) {
  const { supabase } = await requireUser();
  const { id } = await params;

  const invoiceId = invoiceIdSchema.safeParse(id);
  if (!invoiceId.success) notFound();

  const [invoiceResult, linesResult, clientsResult] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, number, status, client_id, payment_terms_days, irpf_rate, notes, updated_at")
      .eq("id", invoiceId.data)
      .maybeSingle(),
    supabase
      .from("invoice_lines")
      .select("position, description, quantity, unit_price, vat_rate")
      .eq("invoice_id", invoiceId.data)
      .order("position"),
    supabase.from("clients").select("id, name, tax_id").order("name"),
  ]);

  if (invoiceResult.error || linesResult.error || clientsResult.error) {
    console.error("EditInvoiceEditor: select falló", {
      code: invoiceResult.error?.code ?? linesResult.error?.code ?? clientsResult.error?.code,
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

  const detailHref = `/facturas/${invoice.id}`;

  if (!isInvoiceEditable(parseInvoiceStatus(invoice.status))) {
    const invoiceName = invoice.number ? `la factura ${invoice.number}` : "esta factura";
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700">
        <p className="text-zinc-700 dark:text-zinc-300">
          Solo se pueden editar facturas en borrador, y {invoiceName} ya se ha emitido.
        </p>
        <p>
          <Link href={detailHref} className={linkClassName}>
            Ver {invoiceName}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-zinc-700 dark:text-zinc-300">
        Factura en borrador. El número y las fechas se asignan al emitir.
      </p>
      <InvoiceForm
        key={`${invoice.id}:${invoice.updated_at}`}
        action={updateInvoiceAction.bind(null, invoice.id)}
        initialState={invoiceFormStateFromRows(invoice, linesResult.data)}
        clients={clientsResult.data}
        today={isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE)}
        submitLabel="Guardar cambios"
        cancelHref={detailHref}
      />
    </div>
  );
}
