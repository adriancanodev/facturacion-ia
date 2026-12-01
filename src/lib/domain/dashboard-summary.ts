import { formatIsoDate, isValidIsoDate } from "./date";
import { numericToHundredths } from "./document-form";
import { clientSnapshotSchema } from "./invoice-snapshot";
import { isOverdue, parseInvoiceStatus } from "./invoice-status";
import { formatCents, type Cents } from "./money";

export const OVERDUE_LIST_LIMIT = 5;

const INVOICE_NUMBER_PATTERN = /^(\d{4})-(\d{4,})$/;
const ISO_DATE_PARTS_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export type DashboardInvoiceSource = {
  id: string;
  number: string | null;
  status: string;
  issue_date: string | null;
  due_date: string | null;
  subtotal: number;
  total: number;
  client_snapshot: unknown;
};

export type DashboardAmount = {
  cents: Cents;
  formatted: string;
  count: number;
};

export type DashboardOverdueInvoice = {
  id: string;
  number: string;
  clientName: string;
  dueDate: string;
  totalCents: Cents;
  total: string;
  daysOverdue: number;
  daysOverdueLabel: string;
};

export type DashboardSummary = {
  billedThisMonth: DashboardAmount;
  billedThisYear: DashboardAmount;
  pending: DashboardAmount;
  overdue: DashboardAmount;
  overdueList: DashboardOverdueInvoice[];
};

type CountedInvoice = {
  source: DashboardInvoiceSource;
  status: "issued" | "paid";
  issueDate: string;
  dueDate: string;
  subtotalCents: Cents;
  totalCents: Cents;
};

type ParsedNumber = { text: string; year: number; sequence: number };

type Accumulator = { cents: Cents; count: number };

function corrupt(detail: string): never {
  throw new Error(`buildDashboardSummary: ${detail}`);
}

function requiredDate(value: string | null, name: string): string {
  if (value === null || !isValidIsoDate(value)) {
    corrupt(`${name} no válida en una factura emitida: ${JSON.stringify(value)}`);
  }
  return value;
}

function parseNumber(value: string | null): ParsedNumber {
  const match = value === null ? null : INVOICE_NUMBER_PATTERN.exec(value);
  if (value === null || !match) {
    corrupt(`número no válido en una factura emitida: ${JSON.stringify(value)}`);
  }
  return { text: value, year: Number(match[1]), sequence: Number(match[2]) };
}

function clientNameOf(snapshot: unknown): string {
  const parsed = clientSnapshotSchema.safeParse(snapshot);
  if (!parsed.success) corrupt("client_snapshot no válido en una factura emitida.");
  return parsed.data.name;
}

function epochDay(isoDate: string): number {
  const match = ISO_DATE_PARTS_PATTERN.exec(isoDate);
  if (!match) corrupt(`fecha no válida: ${JSON.stringify(isoDate)}`);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const year = Number(match[1]) - (month <= 2 ? 1 : 0);
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

export function daysBetweenIsoDates(from: string, to: string): number {
  if (!isValidIsoDate(from) || !isValidIsoDate(to)) {
    throw new RangeError(
      `daysBetweenIsoDates: fecha no válida: ${JSON.stringify(from)} / ${JSON.stringify(to)}`,
    );
  }
  return epochDay(to) - epochDay(from);
}

function formatDays(days: number): string {
  return days === 1 ? "1 día" : `${days} días`;
}

function addCents(a: Cents, b: Cents): Cents {
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) {
    throw new RangeError(
      "buildDashboardSummary: la suma de importes no se puede representar con exactitud.",
    );
  }
  return sum;
}

function sumBy(
  invoices: readonly CountedInvoice[],
  amountOf: (invoice: CountedInvoice) => Cents,
): DashboardAmount {
  const totals = invoices.reduce<Accumulator>(
    (acc, invoice) => ({ cents: addCents(acc.cents, amountOf(invoice)), count: acc.count + 1 }),
    { cents: 0, count: 0 },
  );
  return { ...totals, formatted: formatCents(totals.cents) };
}

function toCountedInvoice(source: DashboardInvoiceSource): CountedInvoice | null {
  const status = parseInvoiceStatus(source.status);
  if (status === "draft") return null;
  return {
    source,
    status,
    issueDate: requiredDate(source.issue_date, "fecha de emisión"),
    dueDate: requiredDate(source.due_date, "fecha de vencimiento"),
    subtotalCents: numericToHundredths(source.subtotal),
    totalCents: numericToHundredths(source.total),
  };
}

function compareOverdue(
  a: { dueDate: string; number: ParsedNumber },
  b: { dueDate: string; number: ParsedNumber },
): number {
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
  if (a.number.year !== b.number.year) return a.number.year - b.number.year;
  return a.number.sequence - b.number.sequence;
}

function buildOverdueList(
  overdue: readonly CountedInvoice[],
  today: string,
): DashboardOverdueInvoice[] {
  return overdue
    .map((invoice) => ({
      invoice,
      dueDate: invoice.dueDate,
      number: parseNumber(invoice.source.number),
    }))
    .sort(compareOverdue)
    .slice(0, OVERDUE_LIST_LIMIT)
    .map(({ invoice, number }) => {
      const daysOverdue = daysBetweenIsoDates(invoice.dueDate, today);
      return {
        id: invoice.source.id,
        number: number.text,
        clientName: clientNameOf(invoice.source.client_snapshot),
        dueDate: formatIsoDate(invoice.dueDate),
        totalCents: invoice.totalCents,
        total: formatCents(invoice.totalCents),
        daysOverdue,
        daysOverdueLabel: formatDays(daysOverdue),
      };
    });
}

export function buildDashboardSummary(
  invoices: readonly DashboardInvoiceSource[],
  today: string,
): DashboardSummary {
  if (!isValidIsoDate(today)) {
    throw new RangeError(
      `buildDashboardSummary: la fecha de hoy no es válida: ${JSON.stringify(today)}`,
    );
  }

  const counted = invoices
    .map(toCountedInvoice)
    .filter((invoice): invoice is CountedInvoice => invoice !== null);

  const thisYear = counted.filter((invoice) => invoice.issueDate.slice(0, 4) === today.slice(0, 4));
  const thisMonth = thisYear.filter(
    (invoice) => invoice.issueDate.slice(0, 7) === today.slice(0, 7),
  );
  const pending = counted.filter((invoice) => invoice.status === "issued");
  const overdue = pending.filter((invoice) => isOverdue(invoice.status, invoice.dueDate, today));

  return {
    billedThisMonth: sumBy(thisMonth, (invoice) => invoice.subtotalCents),
    billedThisYear: sumBy(thisYear, (invoice) => invoice.subtotalCents),
    pending: sumBy(pending, (invoice) => invoice.totalCents),
    overdue: sumBy(overdue, (invoice) => invoice.totalCents),
    overdueList: buildOverdueList(overdue, today),
  };
}
