import {
  MAX_AMOUNT_CENTS,
  MAX_QUANTITY_HUNDREDTHS,
  bigintToSafeNumber,
  parseDecimalToHundredths,
  type Cents,
} from "./money";
import type { DocumentLineFormValues } from "./document-form";
import {
  MAX_IRPF_RATE_HUNDREDTHS,
  VAT_RATES,
  calculateLineBase,
  computeDocumentTotals,
  findAmountRangeIssue,
  type DocumentLineAmounts,
  type DocumentTotals,
  type VatRate,
} from "./document-totals";

export type LiveDocumentValues = {
  irpf_rate: string;
  lines: readonly DocumentLineFormValues[];
};

export type LiveDocumentSummary = Omit<DocumentTotals, "lines">;

export type LiveDocumentTotals = {
  lineBases: Array<Cents | null>;
  includedLineCount: number;
  irpfRateHundredths: number | null;
  summary: LiveDocumentSummary | null;
  totalTooLarge: boolean;
};

function parseVatRate(text: string): VatRate | null {
  const trimmed = text.trim();
  return VAT_RATES.find((rate) => String(rate) === trimmed) ?? null;
}

function parseLineAmounts(line: DocumentLineFormValues): DocumentLineAmounts | null {
  const quantity = parseDecimalToHundredths(line.quantity, MAX_QUANTITY_HUNDREDTHS);
  const unitPrice = parseDecimalToHundredths(line.unit_price, MAX_AMOUNT_CENTS);
  const vatRate = parseVatRate(line.vat_rate);
  if (!quantity.ok || quantity.value === 0 || !unitPrice.ok || vatRate === null) return null;

  return {
    quantity_hundredths: quantity.value,
    unit_price_cents: unitPrice.value,
    vat_rate: vatRate,
  };
}

function lineBaseWithinRange(amounts: DocumentLineAmounts): Cents | null {
  const base = calculateLineBase(amounts.quantity_hundredths, amounts.unit_price_cents);
  return base > BigInt(MAX_AMOUNT_CENTS) ? null : bigintToSafeNumber(base);
}

function parseIrpfRate(text: string): number | null {
  if (text.trim() === "") return 0;
  const result = parseDecimalToHundredths(text, MAX_IRPF_RATE_HUNDREDTHS);
  return result.ok ? result.value : null;
}

export function computeLiveDocumentTotals(values: LiveDocumentValues): LiveDocumentTotals {
  const includedLines: DocumentLineAmounts[] = [];
  const lineBases = values.lines.map((line) => {
    const amounts = parseLineAmounts(line);
    if (amounts === null) return null;
    const base = lineBaseWithinRange(amounts);
    if (base !== null) includedLines.push(amounts);
    return base;
  });

  const irpfRateHundredths = parseIrpfRate(values.irpf_rate);
  const effectiveIrpfRate = irpfRateHundredths ?? 0;
  const result = {
    lineBases,
    includedLineCount: includedLines.length,
    irpfRateHundredths,
  };

  if (includedLines.length === 0) {
    return { ...result, summary: null, totalTooLarge: false };
  }
  if (findAmountRangeIssue(includedLines, effectiveIrpfRate) !== null) {
    return { ...result, summary: null, totalTooLarge: true };
  }

  const { lines: _lines, ...summary } = computeDocumentTotals(includedLines, effectiveIrpfRate);
  return { ...result, summary, totalTooLarge: false };
}
