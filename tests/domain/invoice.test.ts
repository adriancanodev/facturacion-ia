import { describe, expect, it } from "vitest";

import { DOCUMENT_LINES_MAX } from "@/lib/domain/document-lines";
import { computeDocumentTotals } from "@/lib/domain/document-totals";
import {
  DEFAULT_PAYMENT_TERMS_DAYS,
  INVOICE_MESSAGES,
  PAYMENT_TERMS_MAX,
  PAYMENT_TERMS_MIN,
  dueDateFromTerms,
  dueDateHintFromTermsText,
  invoiceFormDataToInput,
  invoiceInputSchema,
  paymentTermsDaysField,
} from "@/lib/domain/invoice";

const CLIENT_ID = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";

const validLine = {
  description: "Diseño de la web",
  quantity: "1,5",
  unit_price: "10,01",
  vat_rate: "21",
};

// Datos válidos de partida: cada test cambia solo lo que le interesa.
const validInput = {
  client_id: CLIENT_ID,
  payment_terms_days: "30",
  irpf_rate: "15",
  notes: "Pago por transferencia.",
  lines: [validLine],
};

function errorsByPath(input: unknown): Record<string, string[]> {
  const result = invoiceInputSchema.safeParse(input);
  if (result.success) return {};
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    (errors[path] ??= []).push(issue.message);
  }
  return errors;
}

function formDataFrom(entries: Array<[string, string]>): FormData {
  const formData = new FormData();
  for (const [name, value] of entries) formData.append(name, value);
  return formData;
}

describe("constantes del plazo de pago", () => {
  it("0 a 120 días, 30 por defecto", () => {
    expect(PAYMENT_TERMS_MIN).toBe(0);
    expect(PAYMENT_TERMS_MAX).toBe(120);
    expect(DEFAULT_PAYMENT_TERMS_DAYS).toBe(30);
  });
});

describe("paymentTermsDaysField", () => {
  it.each([
    ["0", 0],
    ["15", 15],
    ["30", 30],
    ["120", 120],
    [" 60 ", 60],
    ["007", 7],
  ])("acepta %j → %d", (text, days) => {
    expect(paymentTermsDaysField.parse(text)).toBe(days);
  });

  it.each([
    ["", "Indica el plazo de pago en días."],
    ["   ", "Indica el plazo de pago en días."],
    ["-1", "El plazo de pago no puede ser negativo."],
    ["121", "El plazo de pago no puede superar los 120 días."],
    ["99999999999999999999999", "El plazo de pago no puede superar los 120 días."],
    ["1,5", "El plazo de pago debe ser un número entero de días, sin decimales."],
    ["30.0", "El plazo de pago debe ser un número entero de días, sin decimales."],
    ["-1,5", "El plazo de pago debe ser un número entero de días, sin decimales."],
    ["abc", "El plazo de pago debe ser un número de días, por ejemplo 30."],
    ["+30", "El plazo de pago debe ser un número de días, por ejemplo 30."],
    ["1e2", "El plazo de pago debe ser un número de días, por ejemplo 30."],
    ["30 días", "El plazo de pago debe ser un número de días, por ejemplo 30."],
    ["--1", "El plazo de pago debe ser un número de días, por ejemplo 30."],
  ])("rechaza %j", (text, message) => {
    expect(errorsByPath({ ...validInput, payment_terms_days: text })).toEqual({
      payment_terms_days: [message],
    });
  });

  it("es obligatorio: si no llega, pide el plazo", () => {
    const { payment_terms_days: _omitted, ...withoutTerms } = validInput;
    expect(errorsByPath(withoutTerms)).toEqual({
      payment_terms_days: ["Indica el plazo de pago en días."],
    });
  });

  it("un número en vez de texto se rechaza con el mismo mensaje", () => {
    expect(errorsByPath({ ...validInput, payment_terms_days: 30 })).toEqual({
      payment_terms_days: ["Indica el plazo de pago en días."],
    });
  });
});

describe("invoiceInputSchema: datos válidos", () => {
  it("convierte a enteros y no lleva fecha de emisión", () => {
    expect(invoiceInputSchema.parse(validInput)).toEqual({
      client_id: CLIENT_ID,
      payment_terms_days: 30,
      irpf_rate: 1500,
      notes: "Pago por transferencia.",
      lines: [
        {
          description: "Diseño de la web",
          quantity_hundredths: 150,
          unit_price_cents: 1001,
          vat_rate: 21,
        },
      ],
    });
  });

  it("ignora una fecha de emisión si alguien la envía (la pone la BD al emitir)", () => {
    const parsed = invoiceInputSchema.parse({ ...validInput, issue_date: "2020-01-01" });
    expect(parsed).not.toHaveProperty("issue_date");
  });

  it("su salida se puede pasar directamente a computeDocumentTotals", () => {
    const parsed = invoiceInputSchema.parse(validInput);
    const totals = computeDocumentTotals(parsed.lines, parsed.irpf_rate);
    // 1,5 × 10,01 = 15,015 → 15,02; IVA 21 % = 3,15; IRPF 15 % = 2,25.
    expect(totals.subtotal).toBe(1502);
    expect(totals.vat_total).toBe(315);
    expect(totals.irpf_total).toBe(225);
    expect(totals.total).toBe(1592);
  });

  it("notas e IRPF son opcionales (vacíos → null / 0)", () => {
    const parsed = invoiceInputSchema.parse({ ...validInput, notes: "", irpf_rate: "" });
    expect(parsed.notes).toBeNull();
    expect(parsed.irpf_rate).toBe(0);
  });

  it("admite el máximo de líneas", () => {
    const lines = Array.from({ length: DOCUMENT_LINES_MAX }, () => validLine);
    expect(invoiceInputSchema.safeParse({ ...validInput, lines }).success).toBe(true);
  });
});

describe("invoiceInputSchema: errores", () => {
  it("cliente no válido", () => {
    expect(errorsByPath({ ...validInput, client_id: "no-es-uuid" })).toEqual({
      client_id: ["Elige un cliente."],
    });
  });

  it("sin líneas", () => {
    expect(errorsByPath({ ...validInput, lines: [] })).toEqual({
      lines: ["Añade al menos una línea."],
    });
  });

  it("demasiadas líneas, con el mensaje de factura", () => {
    const lines = Array.from({ length: DOCUMENT_LINES_MAX + 1 }, () => validLine);
    expect(errorsByPath({ ...validInput, lines })).toEqual({
      lines: [`Una factura puede tener como máximo ${DOCUMENT_LINES_MAX} líneas.`],
    });
    expect(INVOICE_MESSAGES.tooManyLines).toBe(
      `Una factura puede tener como máximo ${DOCUMENT_LINES_MAX} líneas.`,
    );
  });

  it("errores de línea con su ruta lines.N.campo", () => {
    const badLine = { description: " ", quantity: "0", unit_price: "-5", vat_rate: "16" };
    expect(errorsByPath({ ...validInput, lines: [validLine, badLine] })).toEqual({
      "lines.1.description": ["La descripción es obligatoria."],
      "lines.1.quantity": ["La cantidad debe ser mayor que 0."],
      "lines.1.unit_price": ["El precio no puede ser negativo."],
      "lines.1.vat_rate": ["Elige un tipo de IVA: 21, 10, 4 o 0 %."],
    });
  });

  it("importe de línea que no cabe en la BD: error en la línea", () => {
    const hugeLine = { ...validLine, quantity: "999999999", unit_price: "9999999999" };
    expect(errorsByPath({ ...validInput, lines: [validLine, hugeLine] })).toEqual({
      "lines.1": ["El importe de esta línea es demasiado grande."],
    });
  });

  it("total que no cabe en la BD: mensaje de factura", () => {
    const bigLine = { ...validLine, quantity: "1", unit_price: "9999999999,99", vat_rate: "21" };
    expect(errorsByPath({ ...validInput, lines: [bigLine] })).toEqual({
      lines: ["El total de la factura es demasiado grande."],
    });
  });

  it("el rango de importes no se comprueba si el IRPF ya tiene error", () => {
    const bigLine = { ...validLine, quantity: "1", unit_price: "9999999999,99", vat_rate: "21" };
    expect(errorsByPath({ ...validInput, irpf_rate: "abc", lines: [bigLine] })).toEqual({
      irpf_rate: ["El IRPF debe ser un número, por ejemplo 7 o 15."],
    });
  });

  it("un plazo erróneo no impide comprobar el rango de importes", () => {
    const bigLine = { ...validLine, quantity: "1", unit_price: "9999999999,99", vat_rate: "21" };
    expect(errorsByPath({ ...validInput, payment_terms_days: "", lines: [bigLine] })).toEqual({
      payment_terms_days: ["Indica el plazo de pago en días."],
      lines: ["El total de la factura es demasiado grande."],
    });
  });
});

describe("invoiceFormDataToInput", () => {
  it("lee la cabecera y las líneas indexadas, en orden", () => {
    const formData = formDataFrom([
      ["client_id", CLIENT_ID],
      ["payment_terms_days", "15"],
      ["irpf_rate", "7"],
      ["notes", "Gracias"],
      ["lines[1][description]", "Hosting"],
      ["lines[1][quantity]", "12"],
      ["lines[1][unit_price]", "5"],
      ["lines[1][vat_rate]", "21"],
      ["lines[0][description]", "Diseño"],
      ["lines[0][quantity]", "2"],
      ["lines[0][unit_price]", "100"],
      ["lines[0][vat_rate]", "10"],
    ]);

    expect(invoiceFormDataToInput(formData)).toEqual({
      client_id: CLIENT_ID,
      payment_terms_days: "15",
      irpf_rate: "7",
      notes: "Gracias",
      lines: [
        { description: "Diseño", quantity: "2", unit_price: "100", vat_rate: "10" },
        { description: "Hosting", quantity: "12", unit_price: "5", vat_rate: "21" },
      ],
    });
  });

  it("no lee issue_date aunque llegue y deja ausentes los campos que faltan", () => {
    const formData = formDataFrom([["issue_date", "2020-01-01"]]);
    formData.append("notes", new Blob(["x"]));
    expect(invoiceFormDataToInput(formData)).toEqual({
      client_id: undefined,
      payment_terms_days: undefined,
      irpf_rate: undefined,
      notes: undefined,
      lines: [],
    });
  });

  it("su salida pasa por el esquema", () => {
    const formData = formDataFrom([
      ["client_id", CLIENT_ID],
      ["payment_terms_days", "0"],
      ["lines[0][description]", "Diseño"],
      ["lines[0][quantity]", "2"],
      ["lines[0][unit_price]", "100"],
      ["lines[0][vat_rate]", "4"],
    ]);
    const parsed = invoiceInputSchema.parse(invoiceFormDataToInput(formData));
    expect(parsed.payment_terms_days).toBe(0);
    expect(parsed.irpf_rate).toBe(0);
    expect(parsed.notes).toBeNull();
    expect(parsed.lines).toEqual([
      { description: "Diseño", quantity_hundredths: 200, unit_price_cents: 10000, vat_rate: 4 },
    ]);
  });
});

describe("dueDateFromTerms", () => {
  it.each([
    ["2026-11-30", 0, "2026-11-30"],
    ["2026-11-30", 15, "2026-12-15"],
    ["2026-11-30", 30, "2026-12-30"],
    ["2026-12-15", 30, "2027-01-14"],
    ["2028-01-30", 30, "2028-02-29"],
    ["2026-03-15", 30, "2026-04-14"],
    ["2026-11-30", 120, "2027-03-30"],
  ])("%s + %d días = %s", (issueDate, days, expected) => {
    expect(dueDateFromTerms(issueDate, days)).toBe(expected);
  });

  it.each([-1, 121, 1.5, Number.NaN])("lanza RangeError con un plazo fuera de 0–120: %s", (days) => {
    expect(() => dueDateFromTerms("2026-11-30", days)).toThrow(RangeError);
  });

  it("lanza RangeError con una fecha de emisión no válida", () => {
    expect(() => dueDateFromTerms("30/11/2026", 30)).toThrow(RangeError);
  });
});

describe("dueDateHintFromTermsText", () => {
  it.each([
    ["2026-11-30", "0", "2026-11-30"],
    ["2026-11-30", "30", "2026-12-30"],
    ["2026-11-30", " 15 ", "2026-12-15"],
    ["2026-11-30", "030", "2026-12-30"],
    ["2026-11-30", "120", "2027-03-30"],
    ["2028-01-30", "30", "2028-02-29"],
  ])("%s con plazo %j vence el %s", (issueDate, rawTerms, expected) => {
    expect(dueDateHintFromTermsText(issueDate, rawTerms)).toBe(expected);
  });

  it.each(["", "   ", "abc", "30 días", "1,5", "1.5", "-1", "121", "1e2"])(
    "devuelve null con un plazo no válido: %j",
    (rawTerms) => {
      expect(dueDateHintFromTermsText("2026-11-30", rawTerms)).toBeNull();
    },
  );

  it("lanza RangeError con una fecha de emisión no válida y un plazo válido", () => {
    expect(() => dueDateHintFromTermsText("2026-02-30", "30")).toThrow(RangeError);
  });
});
