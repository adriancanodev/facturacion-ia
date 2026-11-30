import { z } from "zod";

import {
  MAX_AMOUNT_CENTS,
  MAX_QUANTITY_HUNDREDTHS,
  parseDecimalToHundredths,
  type DecimalParseError,
} from "./money";
import {
  MAX_IRPF_RATE_HUNDREDTHS,
  VAT_RATES,
  findAmountRangeIssue,
  type DocumentLineAmounts,
} from "./document-totals";

export const DOCUMENT_LINES_MIN = 1;
export const DOCUMENT_LINES_MAX = 100;
export const DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH = 500;
export const DOCUMENT_NOTES_MAX_LENGTH = 1000;

export type DocumentMessages = {
  tooManyLines: string;
  totalTooLarge: string;
};

type DecimalMessages = Record<DecimalParseError, string> & {
  required: string;
  zero?: string;
};

function decimalTextField(maxValue: number, messages: DecimalMessages) {
  return z
    .string({ error: messages.required })
    .transform((text, ctx) => {
      const result = parseDecimalToHundredths(text, maxValue);
      if (!result.ok) {
        ctx.issues.push({ code: "custom", message: messages[result.error], input: text });
        return z.NEVER;
      }
      if (messages.zero && result.value === 0) {
        ctx.issues.push({ code: "custom", message: messages.zero, input: text });
        return z.NEVER;
      }
      return result.value;
    });
}

const quantityField = decimalTextField(MAX_QUANTITY_HUNDREDTHS, {
  required: "La cantidad es obligatoria.",
  empty: "La cantidad es obligatoria.",
  invalid: "La cantidad debe ser un número, por ejemplo 2 o 1,5.",
  negative: "La cantidad no puede ser negativa.",
  too_many_decimals: "La cantidad admite como máximo 2 decimales.",
  too_large: "La cantidad no puede superar 9.999.999.999,99.",
  zero: "La cantidad debe ser mayor que 0.",
});

const unitPriceField = decimalTextField(MAX_AMOUNT_CENTS, {
  required: "El precio es obligatorio.",
  empty: "El precio es obligatorio.",
  invalid: "El precio debe ser un número, por ejemplo 25 o 12,50.",
  negative: "El precio no puede ser negativo.",
  too_many_decimals: "El precio admite como máximo 2 decimales.",
  too_large: "El precio no puede superar 9.999.999.999,99 €.",
});

const IRPF_MESSAGES: Record<DecimalParseError, string> = {
  empty: "Elige un tipo de IRPF.",
  invalid: "El IRPF debe ser un número, por ejemplo 7 o 15.",
  negative: "El IRPF no puede ser negativo.",
  too_many_decimals: "El IRPF admite como máximo 2 decimales.",
  too_large: "El IRPF no puede superar el 100 %.",
};

export const irpfRateField = z
  .union([z.string(), z.number()], { error: IRPF_MESSAGES.invalid })
  .optional()
  .transform((value, ctx) => {
    const text = value === undefined ? "" : String(value).trim();
    if (text === "") return 0;
    const result = parseDecimalToHundredths(text, MAX_IRPF_RATE_HUNDREDTHS);
    if (!result.ok) {
      ctx.issues.push({ code: "custom", message: IRPF_MESSAGES[result.error], input: value });
      return z.NEVER;
    }
    return result.value;
  });

const VAT_RATE_MESSAGE = "Elige un tipo de IVA: 21, 10, 4 o 0 %.";

const vatRateField = z
  .union([z.string(), z.number()], { error: VAT_RATE_MESSAGE })
  .transform((value, ctx) => {
    const text = String(value).trim();
    const rate = VAT_RATES.find((candidate) => String(candidate) === text);
    if (rate === undefined) {
      ctx.issues.push({ code: "custom", message: VAT_RATE_MESSAGE, input: value });
      return z.NEVER;
    }
    return rate;
  });

export const documentLineSchema = z
  .object({
    description: z
      .string({ error: "La descripción es obligatoria." })
      .trim()
      .min(1, { error: "La descripción es obligatoria." })
      .max(DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH, {
        error: `La descripción no puede superar los ${DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH} caracteres.`,
      }),
    quantity: quantityField,
    unit_price: unitPriceField,
    vat_rate: vatRateField,
  })
  .transform((line) => ({
    description: line.description,
    quantity_hundredths: line.quantity,
    unit_price_cents: line.unit_price,
    vat_rate: line.vat_rate,
  }));

export type DocumentLineInput = z.output<typeof documentLineSchema>;

export function emptyToNull(value: string | undefined): string | null {
  return value === undefined || value === "" ? null : value;
}

export function hasIssuesIn(
  issues: readonly { path?: PropertyKey[] }[],
  fields: string[],
): boolean {
  return issues.some((issue) => fields.includes(String(issue.path?.[0])));
}

export const notesField = z
  .string({ error: "Las notas no son válidas." })
  .trim()
  .max(DOCUMENT_NOTES_MAX_LENGTH, {
    error: `Las notas no pueden superar los ${DOCUMENT_NOTES_MAX_LENGTH} caracteres.`,
  })
  .optional()
  .transform(emptyToNull);

export function documentLinesField(messages: Pick<DocumentMessages, "tooManyLines">) {
  return z
    .array(documentLineSchema, { error: "Añade al menos una línea." })
    .min(DOCUMENT_LINES_MIN, { error: "Añade al menos una línea." })
    .max(DOCUMENT_LINES_MAX, { error: messages.tooManyLines });
}

type AmountRangeTarget = {
  lines: readonly DocumentLineAmounts[];
  irpf_rate: number;
};

// Solo tiene sentido comprobar el rango de importes si las líneas y el IRPF ya son válidos.
export function canCheckAmountRange(payload: {
  issues: readonly { path?: PropertyKey[] }[];
}): boolean {
  return !hasIssuesIn(payload.issues, ["lines", "irpf_rate"]);
}

export function addAmountRangeIssues(
  document: AmountRangeTarget,
  ctx: z.RefinementCtx,
  messages: Pick<DocumentMessages, "totalTooLarge">,
): void {
  const issue = findAmountRangeIssue(document.lines, document.irpf_rate);
  if (issue?.kind === "line_too_large") {
    ctx.addIssue({
      code: "custom",
      path: ["lines", issue.lineIndex],
      message: "El importe de esta línea es demasiado grande.",
    });
  } else if (issue?.kind === "total_too_large") {
    ctx.addIssue({
      code: "custom",
      path: ["lines"],
      message: messages.totalTooLarge,
    });
  }
}

const LINE_FIELDS = ["description", "quantity", "unit_price", "vat_rate"] as const;
type LineField = (typeof LINE_FIELDS)[number];
export type RawDocumentLine = Partial<Record<LineField, string>>;

const LINE_FIELD_NAME = /^lines\[(\d+)\]\[([a-z_]+)\]$/;

function isLineField(value: string): value is LineField {
  return (LINE_FIELDS as readonly string[]).includes(value);
}

export function textOrUndefined(value: FormDataEntryValue | null): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function formDataToDocumentLines(formData: FormData): RawDocumentLine[] {
  const linesByIndex = new Map<number, RawDocumentLine>();

  for (const [name, value] of formData.entries()) {
    const match = LINE_FIELD_NAME.exec(name);
    if (!match || typeof value !== "string" || !isLineField(match[2])) continue;

    const index = Number.parseInt(match[1], 10);
    const line = linesByIndex.get(index) ?? {};
    line[match[2]] = value;
    linesByIndex.set(index, line);
  }

  return [...linesByIndex.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, line]) => line);
}
