import { describe, expect, it } from "vitest";

import { invoiceFormDataToInput, invoiceInputSchema } from "@/lib/domain/invoice";
import {
  INVOICE_HEADER_FIELDS,
  emptyInvoiceFormValues,
  groupInvoiceIssues,
  invoiceFormDataToValues,
  storedInvoiceToFormValues,
  type InvoiceFormValues,
  type StoredInvoice,
} from "@/lib/domain/invoice-form";

const CLIENT_ID = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";

function formDataFrom(entries: Array<[string, string]>): FormData {
  const formData = new FormData();
  for (const [name, value] of entries) formData.append(name, value);
  return formData;
}

// Lo que enviaría el formulario con estos valores (mismos nombres de campo que el editor).
function valuesToFormData(values: InvoiceFormValues): FormData {
  const entries: Array<[string, string]> = INVOICE_HEADER_FIELDS.map((field) => [
    field,
    values[field],
  ]);
  values.lines.forEach((line, index) => {
    for (const [field, value] of Object.entries(line)) {
      entries.push([`lines[${index}][${field}]`, value]);
    }
  });
  return formDataFrom(entries);
}

describe("INVOICE_HEADER_FIELDS", () => {
  it("no incluye fechas: la emisión y el vencimiento los pone la BD al emitir", () => {
    expect(INVOICE_HEADER_FIELDS).toEqual(["client_id", "payment_terms_days", "irpf_rate", "notes"]);
  });
});

describe("emptyInvoiceFormValues", () => {
  it("empieza con plazo 30, IRPF 0 y una línea vacía", () => {
    expect(emptyInvoiceFormValues()).toEqual({
      client_id: "",
      payment_terms_days: "30",
      irpf_rate: "0",
      notes: "",
      lines: [{ description: "", quantity: "", unit_price: "", vat_rate: "21" }],
    });
  });

  it("cada llamada devuelve objetos nuevos", () => {
    const a = emptyInvoiceFormValues();
    const b = emptyInvoiceFormValues();
    a.lines[0].description = "cambiada";
    expect(b.lines[0].description).toBe("");
  });
});

describe("invoiceFormDataToValues", () => {
  it("conserva el texto exacto, sin normalizar", () => {
    const formData = formDataFrom([
      ["client_id", "no-es-un-uuid"],
      ["payment_terms_days", "1,5"],
      ["irpf_rate", "7"],
      ["notes", "  con espacios  "],
      ["lines[0][description]", "Primera"],
      ["lines[0][quantity]", "abc"],
    ]);

    expect(invoiceFormDataToValues(invoiceFormDataToInput(formData))).toEqual({
      client_id: "no-es-un-uuid",
      payment_terms_days: "1,5",
      irpf_rate: "7",
      notes: "  con espacios  ",
      lines: [{ description: "Primera", quantity: "abc", unit_price: "", vat_rate: "" }],
    });
  });

  it("sin campos ni líneas devuelve todo vacío y ninguna línea", () => {
    expect(invoiceFormDataToValues({ lines: [] })).toEqual({
      client_id: "",
      payment_terms_days: "",
      irpf_rate: "",
      notes: "",
      lines: [],
    });
  });
});

describe("groupInvoiceIssues", () => {
  it("reparte errores de cabecera (incluido el plazo), de lista y de línea", () => {
    const errors = groupInvoiceIssues(
      [
        { path: ["payment_terms_days"], message: "El plazo de pago no puede ser negativo." },
        { path: ["client_id"], message: "Elige un cliente." },
        { path: ["lines"], message: "El total de la factura es demasiado grande." },
        { path: ["lines", 1, "vat_rate"], message: "Elige un tipo de IVA: 21, 10, 4 o 0 %." },
        { path: ["lines", 0], message: "El importe de esta línea es demasiado grande." },
      ],
      2,
    );

    expect(errors).toEqual({
      fieldErrors: {
        payment_terms_days: ["El plazo de pago no puede ser negativo."],
        client_id: ["Elige un cliente."],
        lines: ["El total de la factura es demasiado grande."],
      },
      lineErrors: [
        { line: ["El importe de esta línea es demasiado grande."] },
        { vat_rate: ["Elige un tipo de IVA: 21, 10, 4 o 0 %."] },
      ],
      formErrors: [],
    });
  });

  it("issue_date o valid_until no son campos de factura: van a formErrors", () => {
    const errors = groupInvoiceIssues(
      [
        { path: ["issue_date"], message: "a" },
        { path: ["valid_until"], message: "b" },
      ],
      0,
    );
    expect(errors.formErrors).toEqual(["a", "b"]);
    expect(errors.fieldErrors).toEqual({});
  });

  it("los errores reales del esquema llegan a su campo", () => {
    const values: InvoiceFormValues = {
      client_id: CLIENT_ID,
      payment_terms_days: "121",
      irpf_rate: "0",
      notes: "",
      lines: [{ description: "Diseño", quantity: "", unit_price: "10", vat_rate: "21" }],
    };
    const result = invoiceInputSchema.safeParse(invoiceFormDataToInput(valuesToFormData(values)));
    expect(result.success).toBe(false);
    if (result.success) return;

    expect(groupInvoiceIssues(result.error.issues, values.lines.length)).toEqual({
      fieldErrors: { payment_terms_days: ["El plazo de pago no puede superar los 120 días."] },
      lineErrors: [{ quantity: ["La cantidad es obligatoria."] }],
      formErrors: [],
    });
  });
});

describe("storedInvoiceToFormValues", () => {
  const stored: StoredInvoice = {
    client_id: CLIENT_ID,
    payment_terms_days: 60,
    irpf_rate: 15,
    notes: null,
    lines: [
      { position: 1, description: "Hosting anual", quantity: 1, unit_price: 120, vat_rate: 21 },
      { position: 0, description: "Diseño", quantity: 1.5, unit_price: 10.01, vat_rate: 10 },
    ],
  };

  it("convierte los numeric a texto sin float y ordena las líneas por posición", () => {
    expect(storedInvoiceToFormValues(stored)).toEqual({
      client_id: CLIENT_ID,
      payment_terms_days: "60",
      irpf_rate: "15",
      notes: "",
      lines: [
        { description: "Diseño", quantity: "1,5", unit_price: "10,01", vat_rate: "10" },
        { description: "Hosting anual", quantity: "1", unit_price: "120,00", vat_rate: "21" },
      ],
    });
  });

  it("plazo 0 se muestra como \"0\"", () => {
    expect(storedInvoiceToFormValues({ ...stored, payment_terms_days: 0 }).payment_terms_days).toBe(
      "0",
    );
  });

  it("ida y vuelta: guardado → formulario → input da los mismos datos", () => {
    const values = storedInvoiceToFormValues({ ...stored, irpf_rate: 7.5, notes: "Gracias" });
    const parsed = invoiceInputSchema.parse(invoiceFormDataToInput(valuesToFormData(values)));

    expect(parsed).toEqual({
      client_id: CLIENT_ID,
      payment_terms_days: 60,
      irpf_rate: 750,
      notes: "Gracias",
      lines: [
        { description: "Diseño", quantity_hundredths: 150, unit_price_cents: 1001, vat_rate: 10 },
        {
          description: "Hosting anual",
          quantity_hundredths: 100,
          unit_price_cents: 12000,
          vat_rate: 21,
        },
      ],
    });
  });

  it("lanza RangeError si un numeric guardado tiene más de 2 decimales", () => {
    expect(() => storedInvoiceToFormValues({ ...stored, irpf_rate: 7.123 })).toThrow(RangeError);
  });
});
