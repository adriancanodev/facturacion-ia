import type { ZodType } from "zod";
import { formatIsoDate, isValidIsoDate } from "./date";
import { hundredthsToCompactText, numericToHundredths } from "./document-form";
import { buildDocumentSummary } from "./document-summary";
import { isVatRate, type VatRate } from "./document-totals";
import {
  clientSnapshotSchema,
  issuerSnapshotSchema,
  type ClientSnapshot,
  type IssuerSnapshot,
} from "./invoice-snapshot";
import { INVOICE_STATUS_LABELS, parseInvoiceStatus } from "./invoice-status";
import { formatCents } from "./money";

const INVOICE_NUMBER_PATTERN = /^\d{4}-\d{4,}$/;

export type InvoicePdfSource = {
  number: string | null;
  status: string;
  issue_date: string | null;
  due_date: string | null;
  irpf_rate: number;
  notes: string | null;
  subtotal: number;
  vat_total: number;
  irpf_total: number;
  total: number;
  client_snapshot: unknown;
  issuer_snapshot: unknown;
};

export type InvoicePdfLineSource = {
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
  base: number;
};

export type InvoicePdfParty = {
  name: string;
  taxId: string;
  address: string;
  email: string | null;
  phone: string | null;
};

export type InvoicePdfLine = {
  description: string;
  quantity: string;
  unitPrice: string;
  vatRate: string;
  base: string;
};

export type InvoicePdfVatRow = {
  vatRate: string;
  base: string;
  vat: string;
};

export type InvoicePdfTotals = {
  subtotal: string;
  vatBreakdown: InvoicePdfVatRow[] | null;
  vatTotal: string;
  irpf: { rate: string; amount: string } | null;
  total: string;
};

export type InvoicePdfData = {
  fileName: string;
  title: string;
  number: string;
  status: "issued" | "paid";
  statusLabel: string;
  issueDate: string;
  dueDate: string;
  issuer: InvoicePdfParty;
  client: InvoicePdfParty;
  lines: InvoicePdfLine[];
  totals: InvoicePdfTotals;
  notes: string | null;
};

export type InvoicePdfResult =
  | { ok: true; data: InvoicePdfData }
  | { ok: false; error: "invoice_not_issued" };

function corrupt(detail: string): never {
  throw new Error(`buildInvoicePdfData: ${detail}`);
}

function requiredDate(value: string | null, name: string): string {
  if (value === null || !isValidIsoDate(value)) {
    corrupt(`${name} no válida en una factura emitida: ${JSON.stringify(value)}`);
  }
  return formatIsoDate(value);
}

function requiredNumber(value: string | null): string {
  if (value === null || !INVOICE_NUMBER_PATTERN.test(value)) {
    corrupt(`número no válido en una factura emitida: ${JSON.stringify(value)}`);
  }
  return value;
}

function parseSnapshot<T>(schema: ZodType<T>, value: unknown, name: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) corrupt(`${name} no válido en una factura emitida.`);
  return parsed.data;
}

function issuerToParty(issuer: IssuerSnapshot): InvoicePdfParty {
  return {
    name: issuer.name,
    taxId: issuer.tax_id,
    address: issuer.address,
    email: issuer.email,
    phone: issuer.phone,
  };
}

function clientToParty(client: ClientSnapshot): InvoicePdfParty {
  return {
    name: client.name,
    taxId: client.tax_id,
    address: client.address,
    email: client.email,
    phone: null,
  };
}

function formatRate(rate: VatRate): string {
  return `${rate} %`;
}

function toPdfLine(line: InvoicePdfLineSource): InvoicePdfLine {
  if (!isVatRate(line.vat_rate)) {
    corrupt(`tipo de IVA no válido en una línea: ${line.vat_rate}`);
  }
  return {
    description: line.description,
    quantity: hundredthsToCompactText(numericToHundredths(line.quantity)),
    unitPrice: formatCents(numericToHundredths(line.unit_price)),
    vatRate: formatRate(line.vat_rate),
    base: formatCents(numericToHundredths(line.base)),
  };
}

function buildTotals(
  invoice: InvoicePdfSource,
  lines: readonly InvoicePdfLineSource[],
): InvoicePdfTotals {
  const summary = buildDocumentSummary(invoice, lines);
  return {
    subtotal: formatCents(summary.subtotal),
    vatBreakdown:
      summary.vatBreakdown?.map((entry) => ({
        vatRate: formatRate(entry.vat_rate),
        base: formatCents(entry.base),
        vat: formatCents(entry.vat),
      })) ?? null,
    vatTotal: formatCents(summary.vatTotal),
    irpf:
      summary.irpfRateHundredths === 0
        ? null
        : {
            rate: `${hundredthsToCompactText(summary.irpfRateHundredths)} %`,
            amount: formatCents(-summary.irpfTotal),
          },
    total: formatCents(summary.total),
  };
}

function normalizeNotes(notes: string | null): string | null {
  const trimmed = notes?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

export function invoicePdfFileName(invoiceNumber: string): string {
  return `factura-${invoiceNumber}.pdf`;
}

export function invoicePdfTitle(invoiceNumber: string): string {
  return `Factura ${invoiceNumber}`;
}

export function buildInvoicePdfData(
  invoice: InvoicePdfSource,
  lines: readonly InvoicePdfLineSource[],
): InvoicePdfResult {
  const status = parseInvoiceStatus(invoice.status);
  if (status === "draft") return { ok: false, error: "invoice_not_issued" };

  const number = requiredNumber(invoice.number);
  const issueDate = requiredDate(invoice.issue_date, "fecha de emisión");
  const dueDate = requiredDate(invoice.due_date, "fecha de vencimiento");
  const issuer = parseSnapshot(issuerSnapshotSchema, invoice.issuer_snapshot, "issuer_snapshot");
  const client = parseSnapshot(clientSnapshotSchema, invoice.client_snapshot, "client_snapshot");
  if (lines.length === 0) corrupt("una factura emitida debe tener líneas.");

  return {
    ok: true,
    data: {
      fileName: invoicePdfFileName(number),
      title: invoicePdfTitle(number),
      number,
      status,
      statusLabel: INVOICE_STATUS_LABELS[status],
      issueDate,
      dueDate,
      issuer: issuerToParty(issuer),
      client: clientToParty(client),
      lines: lines.map(toPdfLine),
      totals: buildTotals(invoice, lines),
      notes: normalizeNotes(invoice.notes),
    },
  };
}
