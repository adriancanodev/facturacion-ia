import Link from "next/link";
import { Suspense } from "react";
import { OverdueInvoicesList } from "@/components/dashboard/overdue-invoices-list";
import { StatCard } from "@/components/dashboard/stat-card";
import { requireUser } from "@/lib/auth/session";
import { buildDashboardSummary } from "@/lib/domain/dashboard-summary";
import { BUSINESS_TIME_ZONE, formatMonthAndYear, isoDateInTimeZone } from "@/lib/domain/date";
import { formatInvoiceCount, formatUnpaidInvoiceCount } from "@/lib/domain/invoice-count";

const linkClassName =
  "font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:text-zinc-50 dark:hover:text-zinc-300 dark:focus-visible:outline-zinc-100";

const BILLED_DETAIL = "Base imponible, sin IVA";

export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      {/* Fuera de Suspense: forma parte del shell estático (PPR). */}
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
        Panel
      </h1>

      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

async function DashboardContent() {
  const { supabase } = await requireUser();

  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("id, number, status, issue_date, due_date, subtotal, total, client_snapshot")
    .neq("status", "draft");

  if (error) {
    console.error("DashboardContent: select falló", { code: error.code });
    return (
      <p
        role="alert"
        className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
      >
        No hemos podido cargar tu panel. Recarga la página en unos segundos.
      </p>
    );
  }

  const today = isoDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
  const summary = buildDashboardSummary(invoices, today);

  return (
    <>
      <p className="-mt-4 text-zinc-700 dark:text-zinc-300">{formatMonthAndYear(today)}</p>

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Facturado este mes"
          value={summary.billedThisMonth.formatted}
          detail={`${BILLED_DETAIL} · ${formatInvoiceCount(summary.billedThisMonth.count)}`}
        />
        <StatCard
          label="Facturado este año"
          value={summary.billedThisYear.formatted}
          detail={`${BILLED_DETAIL} · ${formatInvoiceCount(summary.billedThisYear.count)}`}
        />
        <StatCard
          label="Pendiente de cobro"
          value={summary.pending.formatted}
          detail={formatUnpaidInvoiceCount(summary.pending.count)}
          link={{
            href: "/facturas",
            text: "Ver facturas",
            ariaLabel: "Ver facturas pendientes de cobro",
          }}
        />
        <StatCard
          label="Vencidas"
          value={summary.overdue.formatted}
          detail={formatInvoiceCount(summary.overdue.count)}
          highlighted={summary.overdue.count > 0}
          link={{ href: "/facturas", text: "Ver facturas", ariaLabel: "Ver facturas vencidas" }}
        />
      </dl>

      {invoices.length === 0 ? <NoIssuedInvoices /> : null}

      {summary.overdueList.length > 0 ? (
        <OverdueInvoicesList
          invoices={summary.overdueList}
          showViewAll={summary.overdue.count > summary.overdueList.length}
        />
      ) : null}
    </>
  );
}

function NoIssuedInvoices() {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center dark:border-zinc-700">
      <p className="text-zinc-700 dark:text-zinc-300">Aún no has emitido ninguna factura.</p>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Cuando emitas la primera, aquí verás lo facturado, lo pendiente de cobro y lo vencido.
      </p>
      <p className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2">
        <Link href="/facturas/nuevo" className={linkClassName}>
          Crear una factura
        </Link>
        <Link href="/presupuestos" className={linkClassName}>
          Ver tus presupuestos
        </Link>
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">Cargando tu panel…</span>
      <div
        aria-hidden="true"
        className="-mt-2 h-5 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800"
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            aria-hidden="true"
            className="h-32 w-full animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800"
          />
        ))}
      </div>
    </div>
  );
}
