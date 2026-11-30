import { describe, expect, it } from "vitest";

import {
  DEFAULT_VAT_RATE,
  DOCUMENT_LINE_FIELDS,
  emptyDocumentLineValues,
  groupDocumentIssues,
  hundredthsToCompactText,
  hundredthsToFixedText,
  numericToHundredths,
  rawLinesToFormValues,
  storedLinesToFormValues,
  type StoredDocumentLine,
} from "@/lib/domain/document-form";

describe("valores vacíos de línea", () => {
  it("una línea vacía lleva IVA 21 % por defecto", () => {
    expect(DEFAULT_VAT_RATE).toBe(21);
    expect(emptyDocumentLineValues()).toEqual({
      description: "",
      quantity: "",
      unit_price: "",
      vat_rate: "21",
    });
  });

  it("cada llamada devuelve un objeto nuevo", () => {
    const a = emptyDocumentLineValues();
    const b = emptyDocumentLineValues();
    a.description = "cambiada";
    expect(b.description).toBe("");
  });

  it("los campos de línea son descripción, cantidad, precio e IVA", () => {
    expect(DOCUMENT_LINE_FIELDS).toEqual(["description", "quantity", "unit_price", "vat_rate"]);
  });
});

describe("rawLinesToFormValues", () => {
  it("conserva el texto exacto y rellena con vacío los campos que faltan", () => {
    expect(
      rawLinesToFormValues([
        { description: "Primera", quantity: "1,5", unit_price: "12,345", vat_rate: "10" },
        { description: "Segunda", quantity: "abc" },
        {},
      ]),
    ).toEqual([
      { description: "Primera", quantity: "1,5", unit_price: "12,345", vat_rate: "10" },
      { description: "Segunda", quantity: "abc", unit_price: "", vat_rate: "" },
      { description: "", quantity: "", unit_price: "", vat_rate: "" },
    ]);
  });

  it("sin líneas devuelve un array vacío", () => {
    expect(rawLinesToFormValues([])).toEqual([]);
  });
});

describe("groupDocumentIssues", () => {
  // Cabecera inventada: el agrupado no depende de los campos de un documento concreto.
  const HEADER_FIELDS = ["customer", "due_days"] as const;

  it("usa los campos de cabecera que recibe", () => {
    const errors = groupDocumentIssues(
      [
        { path: ["customer"], message: "Falta el cliente." },
        { path: ["due_days"], message: "Plazo no válido." },
        { path: ["client_id"], message: "No es de esta cabecera." },
        { path: ["lines"], message: "Total demasiado grande." },
        { path: ["lines", 0, "unit_price"], message: "Precio no válido." },
      ],
      1,
      HEADER_FIELDS,
    );

    expect(errors).toEqual({
      fieldErrors: {
        customer: ["Falta el cliente."],
        due_days: ["Plazo no válido."],
        lines: ["Total demasiado grande."],
      },
      lineErrors: [{ unit_price: ["Precio no válido."] }],
      formErrors: ["No es de esta cabecera."],
    });
  });

  it("sin campos de cabecera, todo lo que no es de líneas va a formErrors", () => {
    const errors = groupDocumentIssues(
      [
        { path: ["customer"], message: "a" },
        { path: ["lines", 0], message: "b" },
      ],
      1,
      [],
    );
    expect(errors).toEqual({
      fieldErrors: {},
      lineErrors: [{ line: ["b"] }],
      formErrors: ["a"],
    });
  });

  it("un índice de línea fuera de rango va a la lista en vez de perderse", () => {
    const errors = groupDocumentIssues(
      [{ path: ["lines", 3, "quantity"], message: "fuera" }],
      2,
      HEADER_FIELDS,
    );
    expect(errors.fieldErrors.lines).toEqual(["fuera"]);
    expect(errors.lineErrors).toEqual([{}, {}]);
  });
});

describe("numericToHundredths", () => {
  it.each([
    [0, 0],
    [0.01, 1],
    [0.1, 10],
    [12.5, 1250],
    [15, 1500],
    [1583.25, 158325],
    [9999999999.99, 999999999999],
  ])("%d → %i centésimas", (value, expected) => {
    expect(numericToHundredths(value)).toBe(expected);
  });

  it.each([0.001, -1, Number.NaN, Number.POSITIVE_INFINITY, 1e21])(
    "rechaza %d (más de 2 decimales, negativo o no representable)",
    (value) => {
      expect(() => numericToHundredths(value)).toThrow(RangeError);
    },
  );
});

describe("texto del formulario", () => {
  it.each([
    [0, "0,00"],
    [1, "0,01"],
    [1250, "12,50"],
    [100000, "1000,00"],
  ])("fijo: %i → %j", (value, expected) => {
    expect(hundredthsToFixedText(value)).toBe(expected);
  });

  it.each([
    [0, "0"],
    [1, "0,01"],
    [10, "0,1"],
    [100, "1"],
    [750, "7,5"],
    [1000, "10"],
    [1500, "15"],
    [10050, "100,5"],
    [10000, "100"],
  ])("compacto: %i → %j", (value, expected) => {
    expect(hundredthsToCompactText(value)).toBe(expected);
  });
});

describe("storedLinesToFormValues", () => {
  const stored: StoredDocumentLine[] = [
    { position: 1, description: "Segunda", quantity: 500, unit_price: 0.85, vat_rate: 21 },
    { position: 0, description: "Primera", quantity: 1.5, unit_price: 33.33, vat_rate: 0 },
  ];

  it("pasa los numeric a texto del formulario y ordena por posición", () => {
    expect(storedLinesToFormValues(stored)).toEqual([
      { description: "Primera", quantity: "1,5", unit_price: "33,33", vat_rate: "0" },
      { description: "Segunda", quantity: "500", unit_price: "0,85", vat_rate: "21" },
    ]);
  });

  it("no modifica las líneas recibidas", () => {
    storedLinesToFormValues(stored);
    expect(stored.map((line) => line.position)).toEqual([1, 0]);
  });

  it("sin líneas devuelve un array vacío", () => {
    expect(storedLinesToFormValues([])).toEqual([]);
  });

  it("lanza si la BD devuelve un valor con más de 2 decimales", () => {
    expect(() =>
      storedLinesToFormValues([
        { position: 0, description: "x", quantity: 1, unit_price: 1.005, vat_rate: 21 },
      ]),
    ).toThrow(RangeError);
  });
});
