import { DECIMAL_PLACES, parseDecimalToHundredths, toDecimalString } from "./money";
import type { RawDocumentLine } from "./document-lines";
import type { VatRate } from "./document-totals";

export const DOCUMENT_LINE_FIELDS = [
  "description",
  "quantity",
  "unit_price",
  "vat_rate",
] as const;
export type DocumentLineField = (typeof DOCUMENT_LINE_FIELDS)[number];

export const DEFAULT_VAT_RATE: VatRate = 21;

export type DocumentLineFormValues = Record<DocumentLineField, string>;

export type DocumentFieldErrors<HeaderField extends string> = Partial<
  Record<HeaderField | "lines", string[]>
>;

export type DocumentLineErrors = Partial<Record<DocumentLineField | "line", string[]>>;

export type DocumentValidationErrors<HeaderField extends string> = {
  fieldErrors: DocumentFieldErrors<HeaderField>;
  lineErrors: DocumentLineErrors[];
  formErrors: string[];
};

export type ValidationIssue = {
  readonly path: readonly PropertyKey[];
  readonly message: string;
};

export function emptyDocumentLineValues(): DocumentLineFormValues {
  return { description: "", quantity: "", unit_price: "", vat_rate: String(DEFAULT_VAT_RATE) };
}

export function rawLinesToFormValues(
  lines: readonly RawDocumentLine[],
): DocumentLineFormValues[] {
  return lines.map((line) => ({
    description: line.description ?? "",
    quantity: line.quantity ?? "",
    unit_price: line.unit_price ?? "",
    vat_rate: line.vat_rate ?? "",
  }));
}

function isHeaderField<HeaderField extends string>(
  value: PropertyKey | undefined,
  headerFields: readonly HeaderField[],
): value is HeaderField {
  return value !== undefined && (headerFields as readonly PropertyKey[]).includes(value);
}

function isLineField(value: PropertyKey | undefined): value is DocumentLineField {
  return value !== undefined && (DOCUMENT_LINE_FIELDS as readonly PropertyKey[]).includes(value);
}

function addError<Key extends string>(
  target: Partial<Record<Key, string[]>>,
  key: Key,
  message: string,
): void {
  (target[key] ??= []).push(message);
}

export function groupDocumentIssues<HeaderField extends string>(
  issues: readonly ValidationIssue[],
  lineCount: number,
  headerFields: readonly HeaderField[],
): DocumentValidationErrors<HeaderField> {
  const fieldErrors: DocumentFieldErrors<HeaderField> = {};
  const lineErrors: DocumentLineErrors[] = Array.from({ length: lineCount }, () => ({}));
  const formErrors: string[] = [];

  for (const { path, message } of issues) {
    const [first, index, field] = path;

    if (isHeaderField(first, headerFields) && path.length === 1) {
      addError(fieldErrors, first, message);
      continue;
    }

    if (first !== "lines") {
      formErrors.push(message);
      continue;
    }

    if (path.length === 1) {
      addError(fieldErrors, "lines", message);
      continue;
    }

    const lineIndex = typeof index === "number" ? index : Number.NaN;
    const lineError = lineErrors[lineIndex];
    if (!Number.isInteger(lineIndex) || lineError === undefined) {
      addError(fieldErrors, "lines", message);
      continue;
    }

    addError(lineError, path.length === 3 && isLineField(field) ? field : "line", message);
  }

  return { fieldErrors, lineErrors, formErrors };
}

export function numericToHundredths(value: number): number {
  const result = parseDecimalToHundredths(String(value), Number.MAX_SAFE_INTEGER);
  if (!result.ok) {
    throw new RangeError(`Valor numeric no representable con ${DECIMAL_PLACES} decimales.`);
  }
  return result.value;
}

export function hundredthsToFixedText(value: number): string {
  return toDecimalString(value).replace(".", ",");
}

export function hundredthsToCompactText(value: number): string {
  return hundredthsToFixedText(value).replace(/,?0+$/, "");
}

export type StoredDocumentLine = {
  position: number;
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
};

export function storedLinesToFormValues(
  lines: readonly StoredDocumentLine[],
): DocumentLineFormValues[] {
  return [...lines]
    .sort((a, b) => a.position - b.position)
    .map((line) => ({
      description: line.description,
      quantity: hundredthsToCompactText(numericToHundredths(line.quantity)),
      unit_price: hundredthsToFixedText(numericToHundredths(line.unit_price)),
      vat_rate: String(line.vat_rate),
    }));
}
