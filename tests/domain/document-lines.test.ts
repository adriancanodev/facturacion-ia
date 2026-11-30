import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  DOCUMENT_LINES_MAX,
  DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH,
  DOCUMENT_NOTES_MAX_LENGTH,
  addAmountRangeIssues,
  canCheckAmountRange,
  documentLineSchema,
  documentLinesField,
  emptyToNull,
  formDataToDocumentLines,
  hasIssuesIn,
  irpfRateField,
  notesField,
  textOrUndefined,
  type DocumentMessages,
} from "@/lib/domain/document-lines";

// Mensajes de prueba distintos de los del presupuesto: así se ve que salen de quien
// construye el esquema y no están fijos en el módulo común.
const TEST_MESSAGES: DocumentMessages = {
  tooManyLines: "Este documento tiene demasiadas líneas.",
  totalTooLarge: "El total de este documento es demasiado grande.",
};

const testSchema = z
  .object({
    irpf_rate: irpfRateField,
    notes: notesField,
    lines: documentLinesField(TEST_MESSAGES),
  })
  .superRefine((document, ctx) => addAmountRangeIssues(document, ctx, TEST_MESSAGES), {
    when: canCheckAmountRange,
  });

const validLine = { description: "Servicio", quantity: "2", unit_price: "10,50", vat_rate: "21" };

function errorsByPath(schema: z.ZodType, input: unknown): Record<string, string[]> {
  const result = schema.safeParse(input);
  if (result.success) return {};
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    (errors[issue.path.join(".")] ??= []).push(issue.message);
  }
  return errors;
}

describe("documentLineSchema", () => {
  it("convierte la línea a enteros (centésimas, céntimos) y recorta la descripción", () => {
    expect(documentLineSchema.parse({ ...validLine, description: "  Servicio  " })).toEqual({
      description: "Servicio",
      quantity_hundredths: 200,
      unit_price_cents: 1050,
      vat_rate: 21,
    });
  });

  it.each([
    [{ ...validLine, quantity: "0" }, "quantity", "La cantidad debe ser mayor que 0."],
    [{ ...validLine, unit_price: "-1" }, "unit_price", "El precio no puede ser negativo."],
    [{ ...validLine, vat_rate: "16" }, "vat_rate", "Elige un tipo de IVA: 21, 10, 4 o 0 %."],
    [{ ...validLine, description: " " }, "description", "La descripción es obligatoria."],
    [
      { ...validLine, description: "a".repeat(DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH + 1) },
      "description",
      `La descripción no puede superar los ${DOCUMENT_LINE_DESCRIPTION_MAX_LENGTH} caracteres.`,
    ],
  ])("error en el campo con su ruta (%#)", (line, field, message) => {
    expect(errorsByPath(documentLineSchema, line)).toEqual({ [field]: [message] });
  });
});

describe("irpfRateField y notesField", () => {
  it("IRPF vacío o ausente es 0; con texto, centésimas de %", () => {
    expect(irpfRateField.parse(undefined)).toBe(0);
    expect(irpfRateField.parse(" ")).toBe(0);
    expect(irpfRateField.parse("15,5")).toBe(1550);
    expect(irpfRateField.parse(7)).toBe(700);
  });

  it("IRPF por encima del 100 % da el mensaje en español", () => {
    expect(errorsByPath(irpfRateField, "100,01")).toEqual({ "": ["El IRPF no puede superar el 100 %."] });
  });

  it("notas vacías o ausentes son null; se recortan", () => {
    expect(notesField.parse(undefined)).toBeNull();
    expect(notesField.parse("   ")).toBeNull();
    expect(notesField.parse("  Gracias  ")).toBe("Gracias");
  });

  it("notas demasiado largas", () => {
    expect(errorsByPath(notesField, "a".repeat(DOCUMENT_NOTES_MAX_LENGTH + 1))).toEqual({
      "": [`Las notas no pueden superar los ${DOCUMENT_NOTES_MAX_LENGTH} caracteres.`],
    });
  });
});

describe("documentLinesField: mensajes del documento", () => {
  it("admite justo el máximo de líneas", () => {
    const lines = Array.from({ length: DOCUMENT_LINES_MAX }, () => validLine);
    expect(testSchema.safeParse({ lines }).success).toBe(true);
  });

  it("demasiadas líneas usa el mensaje recibido", () => {
    const lines = Array.from({ length: DOCUMENT_LINES_MAX + 1 }, () => validLine);
    expect(errorsByPath(testSchema, { lines })).toEqual({ lines: [TEST_MESSAGES.tooManyLines] });
  });

  it("sin líneas", () => {
    expect(errorsByPath(testSchema, { lines: [] })).toEqual({ lines: ["Añade al menos una línea."] });
  });

  it("los errores de línea llevan la ruta lines.N.campo", () => {
    expect(
      errorsByPath(testSchema, { lines: [validLine, { ...validLine, quantity: "abc" }] }),
    ).toEqual({ "lines.1.quantity": ["La cantidad debe ser un número, por ejemplo 2 o 1,5."] });
  });
});

describe("addAmountRangeIssues", () => {
  it("total que no cabe: usa el mensaje recibido, en la ruta lines", () => {
    const bigLine = { ...validLine, quantity: "1", unit_price: "9999999999,99", vat_rate: "21" };
    expect(errorsByPath(testSchema, { lines: [bigLine] })).toEqual({
      lines: [TEST_MESSAGES.totalTooLarge],
    });
  });

  it("línea que no cabe: error en lines.N", () => {
    const bigLine = { ...validLine, quantity: "999999999", unit_price: "9999999999" };
    expect(errorsByPath(testSchema, { lines: [validLine, bigLine] })).toEqual({
      "lines.1": ["El importe de esta línea es demasiado grande."],
    });
  });

  it("no comprueba el rango si el IRPF no es válido", () => {
    const bigLine = { ...validLine, quantity: "1", unit_price: "9999999999,99", vat_rate: "21" };
    expect(errorsByPath(testSchema, { irpf_rate: "abc", lines: [bigLine] })).toEqual({
      irpf_rate: ["El IRPF debe ser un número, por ejemplo 7 o 15."],
    });
  });

  it("importes en rango: sin errores", () => {
    expect(testSchema.safeParse({ irpf_rate: "15", lines: [validLine] }).success).toBe(true);
  });
});

describe("canCheckAmountRange y hasIssuesIn", () => {
  it("solo se comprueba el rango si no hay errores en lines ni en irpf_rate", () => {
    expect(canCheckAmountRange({ issues: [] })).toBe(true);
    expect(canCheckAmountRange({ issues: [{ path: ["notes"] }] })).toBe(true);
    expect(canCheckAmountRange({ issues: [{ path: ["lines", 0, "quantity"] }] })).toBe(false);
    expect(canCheckAmountRange({ issues: [{ path: ["irpf_rate"] }] })).toBe(false);
  });

  it("hasIssuesIn mira solo el primer tramo de la ruta", () => {
    expect(hasIssuesIn([{ path: ["issue_date"] }], ["issue_date"])).toBe(true);
    expect(hasIssuesIn([{ path: ["lines", "issue_date"] }], ["issue_date"])).toBe(false);
    expect(hasIssuesIn([{}], ["issue_date"])).toBe(false);
  });
});

describe("emptyToNull y textOrUndefined", () => {
  it("emptyToNull convierte vacío o ausente en null", () => {
    expect(emptyToNull(undefined)).toBeNull();
    expect(emptyToNull("")).toBeNull();
    expect(emptyToNull(" ")).toBe(" ");
    expect(emptyToNull("texto")).toBe("texto");
  });

  it("textOrUndefined solo acepta texto", () => {
    expect(textOrUndefined("hola")).toBe("hola");
    expect(textOrUndefined("")).toBe("");
    expect(textOrUndefined(null)).toBeUndefined();
    expect(textOrUndefined(new File(["x"], "archivo.txt"))).toBeUndefined();
  });
});

describe("formDataToDocumentLines", () => {
  function buildFormData(entries: Array<[string, string]>): FormData {
    const formData = new FormData();
    for (const [name, value] of entries) formData.append(name, value);
    return formData;
  }

  it("agrupa los campos indexados por línea", () => {
    const formData = buildFormData([
      ["client_id", "ignorado"],
      ["lines[0][description]", "Diseño"],
      ["lines[0][quantity]", "2"],
      ["lines[1][description]", "Libro"],
      ["lines[1][vat_rate]", "4"],
    ]);
    expect(formDataToDocumentLines(formData)).toEqual([
      { description: "Diseño", quantity: "2" },
      { description: "Libro", vat_rate: "4" },
    ]);
  });

  it("ordena por índice y compacta los huecos", () => {
    const formData = buildFormData([
      ["lines[3][description]", "C"],
      ["lines[0][description]", "A"],
      ["lines[1][description]", "B"],
    ]);
    expect(formDataToDocumentLines(formData).map((line) => line.description)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("ignora campos desconocidos, nombres mal formados y archivos", () => {
    const formData = buildFormData([
      ["lines[0][base]", "999"],
      ["lines[x][quantity]", "1"],
      ["lines[0]", "nada"],
    ]);
    formData.append("lines[0][description]", new Blob(["x"]), "archivo.txt");
    expect(formDataToDocumentLines(formData)).toEqual([]);
  });
});
