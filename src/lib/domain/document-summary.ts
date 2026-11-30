import type { Cents } from "./money";
import { numericToHundredths } from "./document-form";
import {
  computeDocumentTotals,
  isVatRate,
  type DocumentLineAmounts,
  type VatBreakdownEntry,
} from "./document-totals";

export type StoredDocumentAmounts = {
  irpf_rate: number;
  subtotal: number;
  vat_total: number;
  irpf_total: number;
  total: number;
};

export type StoredDocumentLineAmounts = {
  quantity: number;
  unit_price: number;
  vat_rate: number;
};

export type DocumentSummary = {
  subtotal: Cents;
  vatTotal: Cents;
  irpfRateHundredths: number;
  irpfTotal: Cents;
  total: Cents;
  vatBreakdown: VatBreakdownEntry[] | null;
};

export function buildDocumentSummary(
  stored: StoredDocumentAmounts,
  lines: readonly StoredDocumentLineAmounts[],
): DocumentSummary {
  const irpfRateHundredths = numericToHundredths(stored.irpf_rate);
  const vatTotal = numericToHundredths(stored.vat_total);

  return {
    subtotal: numericToHundredths(stored.subtotal),
    vatTotal,
    irpfRateHundredths,
    irpfTotal: numericToHundredths(stored.irpf_total),
    total: numericToHundredths(stored.total),
    vatBreakdown: recomputeVatBreakdown(lines, irpfRateHundredths, vatTotal),
  };
}

function recomputeVatBreakdown(
  lines: readonly StoredDocumentLineAmounts[],
  irpfRateHundredths: number,
  storedVatTotal: Cents,
): VatBreakdownEntry[] | null {
  if (lines.length === 0) return null;

  // Los datos guardados ya pasaron por las restricciones de la BD; si aun así algo no
  // encaja con el dominio, preferimos no mostrar el desglose antes que romper la página.
  try {
    const amounts: DocumentLineAmounts[] = [];
    for (const line of lines) {
      const lineAmounts = toLineAmounts(line);
      if (lineAmounts === null) return null;
      amounts.push(lineAmounts);
    }

    const totals = computeDocumentTotals(amounts, irpfRateHundredths);
    return totals.vat_total === storedVatTotal ? totals.vat_breakdown : null;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function toLineAmounts(line: StoredDocumentLineAmounts): DocumentLineAmounts | null {
  if (!isVatRate(line.vat_rate)) return null;
  return {
    quantity_hundredths: numericToHundredths(line.quantity),
    unit_price_cents: numericToHundredths(line.unit_price),
    vat_rate: line.vat_rate,
  };
}
