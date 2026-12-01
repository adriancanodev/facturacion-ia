import { describe, expect, it } from "vitest";

import {
  buildInvoicePdfData,
  invoicePdfFileName,
  invoicePdfTitle,
  type InvoicePdfData,
  type InvoicePdfLineSource,
  type InvoicePdfSource,
} from "@/lib/domain/invoice-pdf";

const ISSUER = {
  name: "Demo Consulting S.L.",
  tax_id: "B00000000",
  address: "Calle Ficticia 1, 28000 Madrid",
  email: "hola@demo.test",
  phone: "600000000",
};

const CLIENT = {
  name: "Cliente al Emitir S.L.",
  tax_id: "B87654321",
  address: "Calle Mayor 1, Madrid",
  email: "cliente@demo.test",
};

const LINE: InvoicePdfLineSource = {
  description: "Consultoría",
  quantity: 2,
  unit_price: 500,
  vat_rate: 21,
  base: 1000,
};

function invoice(overrides: Partial<InvoicePdfSource> = {}): InvoicePdfSource {
  return {
    number: "2026-0001",
    status: "issued",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    irpf_rate: 15,
    notes: "Pago por transferencia.",
    subtotal: 1000,
    vat_total: 210,
    irpf_total: 150,
    total: 1060,
    client_snapshot: CLIENT,
    issuer_snapshot: ISSUER,
    ...overrides,
  };
}

function build(
  overrides: Partial<InvoicePdfSource> = {},
  lines: readonly InvoicePdfLineSource[] = [LINE],
): InvoicePdfData {
  const result = buildInvoicePdfData(invoice(overrides), lines);
  if (!result.ok) throw new Error(`Se esperaba ok y llegó ${result.error}`);
  return result.data;
}

describe("buildInvoicePdfData: factura emitida", () => {
  it("devuelve todos los datos ya formateados para pintar", () => {
    expect(build()).toEqual({
      fileName: "factura-2026-0001.pdf",
      title: "Factura 2026-0001",
      number: "2026-0001",
      status: "issued",
      statusLabel: "Emitida",
      issueDate: "30/11/2026",
      dueDate: "30/12/2026",
      issuer: {
        name: "Demo Consulting S.L.",
        taxId: "B00000000",
        address: "Calle Ficticia 1, 28000 Madrid",
        email: "hola@demo.test",
        phone: "600000000",
      },
      client: {
        name: "Cliente al Emitir S.L.",
        taxId: "B87654321",
        address: "Calle Mayor 1, Madrid",
        email: "cliente@demo.test",
        phone: null,
      },
      lines: [
        {
          description: "Consultoría",
          quantity: "2",
          unitPrice: "500,00 €",
          vatRate: "21 %",
          base: "1.000,00 €",
        },
      ],
      totals: {
        subtotal: "1.000,00 €",
        vatBreakdown: [{ vatRate: "21 %", base: "1.000,00 €", vat: "210,00 €" }],
        vatTotal: "210,00 €",
        irpf: { rate: "15 %", amount: "-150,00 €" },
        total: "1.060,00 €",
      },
      notes: "Pago por transferencia.",
    });
  });

  it("una cobrada también tiene PDF y lo indica en el estado", () => {
    const data = build({ status: "paid" });
    expect(data.status).toBe("paid");
    expect(data.statusLabel).toBe("Cobrada");
  });

  it("no muta la entrada", () => {
    const source = invoice();
    const lines = [{ ...LINE }];
    const sourceCopy = structuredClone(source);
    const linesCopy = structuredClone(lines);

    buildInvoicePdfData(source, lines);

    expect(source).toEqual(sourceCopy);
    expect(lines).toEqual(linesCopy);
  });

  it("acepta entradas congeladas (no intenta escribir en ellas)", () => {
    const source = Object.freeze(invoice({ client_snapshot: Object.freeze({ ...CLIENT }) }));
    const lines = Object.freeze([Object.freeze({ ...LINE })]);
    expect(buildInvoicePdfData(source, lines).ok).toBe(true);
  });
});

describe("buildInvoicePdfData: contacto opcional", () => {
  it("sin email ni teléfono deja los campos a null", () => {
    const data = build({
      issuer_snapshot: { ...ISSUER, email: null, phone: null },
      client_snapshot: { ...CLIENT, email: null },
    });
    expect(data.issuer).toMatchObject({ email: null, phone: null });
    expect(data.client).toMatchObject({ email: null, phone: null });
  });

  it("trata el texto vacío o en blanco como ausente", () => {
    const data = build({
      issuer_snapshot: { ...ISSUER, email: "", phone: "   " },
      client_snapshot: { ...CLIENT, email: "  " },
    });
    expect(data.issuer).toMatchObject({ email: null, phone: null });
    expect(data.client.email).toBeNull();
  });

  it("trata la clave ausente como null", () => {
    const { email: _issuerEmail, phone: _issuerPhone, ...issuer } = ISSUER;
    const { email: _clientEmail, ...client } = CLIENT;
    const data = build({ issuer_snapshot: issuer, client_snapshot: client });
    expect(data.issuer).toMatchObject({ email: null, phone: null });
    expect(data.client.email).toBeNull();
  });

  it("con solo uno de los dos contactos conserva el que hay", () => {
    const data = build({ issuer_snapshot: { ...ISSUER, email: null } });
    expect(data.issuer).toMatchObject({ email: null, phone: "600000000" });
  });

  it("recorta los espacios de los campos del snapshot", () => {
    const data = build({ client_snapshot: { ...CLIENT, name: "  Cliente S.L.  " } });
    expect(data.client.name).toBe("Cliente S.L.");
  });

  it("ignora los campos extra del snapshot", () => {
    const data = build({ client_snapshot: { ...CLIENT, phone: "611111111", extra: true } });
    expect(data.client).toMatchObject({ phone: null });
    expect(data.client).not.toHaveProperty("extra");
  });
});

describe("buildInvoicePdfData: IRPF", () => {
  it("con IRPF 0 no hay fila de IRPF", () => {
    const data = build({ irpf_rate: 0, irpf_total: 0, total: 1210 });
    expect(data.totals.irpf).toBeNull();
    expect(data.totals.total).toBe("1.210,00 €");
  });

  it("con IRPF 15 muestra el tipo y el importe en negativo", () => {
    expect(build().totals.irpf).toEqual({ rate: "15 %", amount: "-150,00 €" });
  });

  it("formatea un tipo de IRPF con decimales", () => {
    const data = build({ irpf_rate: 7.5, irpf_total: 75, total: 1135 });
    expect(data.totals.irpf).toEqual({ rate: "7,5 %", amount: "-75,00 €" });
  });
});

describe("buildInvoicePdfData: IVA desglosado por tipo", () => {
  const mixedLines: InvoicePdfLineSource[] = [21, 10, 4, 0].map((vatRate) => ({
    description: `Servicio al ${vatRate} %`,
    quantity: 1,
    unit_price: 100,
    vat_rate: vatRate,
    base: 100,
  }));
  const mixedHeader = {
    irpf_rate: 0,
    subtotal: 400,
    vat_total: 35,
    irpf_total: 0,
    total: 435,
  };

  it("con IVA mixto 21/10/4/0 desglosa base y cuota de cada tipo", () => {
    const data = build(mixedHeader, mixedLines);
    expect(data.totals.vatBreakdown).toEqual([
      { vatRate: "21 %", base: "100,00 €", vat: "21,00 €" },
      { vatRate: "10 %", base: "100,00 €", vat: "10,00 €" },
      { vatRate: "4 %", base: "100,00 €", vat: "4,00 €" },
      { vatRate: "0 %", base: "100,00 €", vat: "0,00 €" },
    ]);
    expect(data.totals.vatTotal).toBe("35,00 €");
    expect(data.lines.map((line) => line.vatRate)).toEqual(["21 %", "10 %", "4 %", "0 %"]);
  });

  it("si el desglose recalculado no cuadra con el IVA guardado, usa lo guardado", () => {
    const data = build({ ...mixedHeader, vat_total: 36, total: 436 }, mixedLines);
    expect(data.totals.vatBreakdown).toBeNull();
    expect(data.totals.vatTotal).toBe("36,00 €");
    expect(data.totals.total).toBe("436,00 €");
  });

  it("solo IVA 0: una fila con cuota cero", () => {
    const data = build(
      { irpf_rate: 0, subtotal: 50, vat_total: 0, irpf_total: 0, total: 50 },
      [{ ...LINE, quantity: 1, unit_price: 50, vat_rate: 0, base: 50 }],
    );
    expect(data.totals.vatBreakdown).toEqual([
      { vatRate: "0 %", base: "50,00 €", vat: "0,00 €" },
    ]);
  });
});

describe("buildInvoicePdfData: límites", () => {
  it("con 1 línea", () => {
    expect(build().lines).toHaveLength(1);
  });

  it("con 100 líneas conserva el orden recibido", () => {
    const lines = Array.from({ length: 100 }, (_, index) => ({
      description: `Línea ${index + 1}`,
      quantity: 1,
      unit_price: 1,
      vat_rate: 21,
      base: 1,
    }));
    const data = build({ irpf_rate: 0, subtotal: 100, vat_total: 21, irpf_total: 0, total: 121 }, lines);
    expect(data.lines).toHaveLength(100);
    expect(data.lines[0].description).toBe("Línea 1");
    expect(data.lines[99].description).toBe("Línea 100");
    expect(data.totals.vatBreakdown).toEqual([
      { vatRate: "21 %", base: "100,00 €", vat: "21,00 €" },
    ]);
  });

  it("con importes grandes agrupa los miles sin perder céntimos", () => {
    const data = build(
      {
        irpf_rate: 0,
        subtotal: 1_000_000_000,
        vat_total: 210_000_000,
        irpf_total: 0,
        total: 1_210_000_000,
      },
      [{ ...LINE, quantity: 1, unit_price: 1_000_000_000, base: 1_000_000_000 }],
    );
    expect(data.lines[0].unitPrice).toBe("1.000.000.000,00 €");
    expect(data.totals.total).toBe("1.210.000.000,00 €");
  });

  it("con el máximo de la columna (9.999.999.999,99 €) no pierde precisión", () => {
    const data = build(
      { irpf_rate: 0, subtotal: 9_999_999_999.99, vat_total: 0, irpf_total: 0, total: 9_999_999_999.99 },
      [{ ...LINE, quantity: 1, unit_price: 9_999_999_999.99, vat_rate: 0, base: 9_999_999_999.99 }],
    );
    expect(data.lines[0].base).toBe("9.999.999.999,99 €");
    expect(data.totals.total).toBe("9.999.999.999,99 €");
  });

  it("con céntimos y cantidades decimales", () => {
    const data = build(
      { irpf_rate: 0, subtotal: 0.99, vat_total: 0.21, irpf_total: 0, total: 1.2 },
      [{ description: "Tornillo", quantity: 1.5, unit_price: 0.66, vat_rate: 21, base: 0.99 }],
    );
    expect(data.lines[0]).toMatchObject({ quantity: "1,5", unitPrice: "0,66 €", base: "0,99 €" });
    expect(data.totals).toMatchObject({ subtotal: "0,99 €", vatTotal: "0,21 €", total: "1,20 €" });
    expect(data.totals.vatBreakdown).toEqual([{ vatRate: "21 %", base: "0,99 €", vat: "0,21 €" }]);
  });

  it("con una factura a cero", () => {
    const data = build(
      { irpf_rate: 0, subtotal: 0, vat_total: 0, irpf_total: 0, total: 0 },
      [{ ...LINE, unit_price: 0, base: 0 }],
    );
    expect(data.totals.total).toBe("0,00 €");
  });

  it("IRPF con base cero no muestra un -0", () => {
    const data = build(
      { subtotal: 0, vat_total: 0, irpf_total: 0, total: 0 },
      [{ ...LINE, unit_price: 0, base: 0 }],
    );
    expect(data.totals.irpf).toEqual({ rate: "15 %", amount: "0,00 €" });
  });

  it("número con más de 4 cifras de secuencia", () => {
    const data = build({ number: "2026-10000" });
    expect(data.fileName).toBe("factura-2026-10000.pdf");
  });
});

describe("buildInvoicePdfData: notas", () => {
  it.each([
    ["null", null],
    ["vacías", ""],
    ["en blanco", "   \n "],
  ])("sin notas (%s) devuelve null", (_label, notes) => {
    expect(build({ notes }).notes).toBeNull();
  });

  it("conserva los saltos de línea interiores", () => {
    expect(build({ notes: "Línea 1\nLínea 2" }).notes).toBe("Línea 1\nLínea 2");
  });
});

describe("buildInvoicePdfData: nombre del archivo", () => {
  it("solo contiene letras, dígitos, guiones y la extensión", () => {
    expect(build().fileName).toMatch(/^factura-\d{4}-\d{4,}\.pdf$/);
  });

  it.each([
    "../2026-0001",
    "2026-0001/../../x",
    "2026-0001\r\nX-Header: 1",
    'factura"2026',
    "2026 0001",
    "26-0001",
    "2026-001",
  ])("lanza con un número que no tiene el formato de serie (%j)", (number) => {
    expect(() => buildInvoicePdfData(invoice({ number }), [LINE])).toThrow(/número no válido/);
  });
});

describe("buildInvoicePdfData: errores", () => {
  it("un borrador devuelve invoice_not_issued sin lanzar", () => {
    const draft = invoice({
      status: "draft",
      number: null,
      issue_date: null,
      due_date: null,
      client_snapshot: null,
      issuer_snapshot: null,
    });
    expect(buildInvoicePdfData(draft, [LINE])).toEqual({ ok: false, error: "invoice_not_issued" });
  });

  it("un borrador devuelve invoice_not_issued aunque no tenga líneas", () => {
    expect(buildInvoicePdfData(invoice({ status: "draft" }), [])).toEqual({
      ok: false,
      error: "invoice_not_issued",
    });
  });

  it("lanza con un estado desconocido", () => {
    expect(() => buildInvoicePdfData(invoice({ status: "sent" }), [LINE])).toThrow(
      /estado de factura no válido/,
    );
  });

  it.each(["issued", "paid"])("una %s sin número lanza", (status) => {
    expect(() => buildInvoicePdfData(invoice({ status, number: null }), [LINE])).toThrow(
      /número no válido/,
    );
  });

  it.each([
    ["sin fecha de emisión", { issue_date: null }, /fecha de emisión/],
    ["con fecha de emisión mal formada", { issue_date: "30/11/2026" }, /fecha de emisión/],
    ["con fecha de emisión imposible", { issue_date: "2026-02-30" }, /fecha de emisión/],
    ["sin vencimiento", { due_date: null }, /fecha de vencimiento/],
  ])("lanza %s", (_label, overrides, message) => {
    expect(() => buildInvoicePdfData(invoice(overrides), [LINE])).toThrow(message);
  });

  it("lanza si una emitida no tiene líneas", () => {
    expect(() => buildInvoicePdfData(invoice(), [])).toThrow(/debe tener líneas/);
  });

  it("lanza con un tipo de IVA no permitido en una línea", () => {
    expect(() => buildInvoicePdfData(invoice(), [{ ...LINE, vat_rate: 7 }])).toThrow(
      /tipo de IVA no válido/,
    );
  });

  it("lanza con un importe con más de 2 decimales (numeric corrupto)", () => {
    expect(() => buildInvoicePdfData(invoice(), [{ ...LINE, base: 1000.001 }])).toThrow(
      RangeError,
    );
  });

  const corruptSnapshots: Array<[string, unknown]> = [
    ["null", null],
    ["undefined", undefined],
    ["un texto", "Empresa"],
    ["un array", [CLIENT]],
    ["sin name", { tax_id: "B1", address: "Calle 1" }],
    ["sin tax_id", { name: "Empresa", address: "Calle 1" }],
    ["sin address", { name: "Empresa", tax_id: "B1" }],
    ["con name vacío", { name: "  ", tax_id: "B1", address: "Calle 1" }],
    ["con tax_id vacío", { name: "Empresa", tax_id: "", address: "Calle 1" }],
    ["con address vacío", { name: "Empresa", tax_id: "B1", address: " " }],
    ["con name numérico", { name: 42, tax_id: "B1", address: "Calle 1" }],
    ["con tax_id null", { name: "Empresa", tax_id: null, address: "Calle 1" }],
    ["con email numérico", { name: "Empresa", tax_id: "B1", address: "Calle 1", email: 5 }],
  ];

  it.each(corruptSnapshots)("lanza con un client_snapshot %s", (_label, snapshot) => {
    expect(() => buildInvoicePdfData(invoice({ client_snapshot: snapshot }), [LINE])).toThrow(
      /client_snapshot no válido/,
    );
  });

  it.each(corruptSnapshots)("lanza con un issuer_snapshot %s", (_label, snapshot) => {
    expect(() => buildInvoicePdfData(invoice({ issuer_snapshot: snapshot }), [LINE])).toThrow(
      /issuer_snapshot no válido/,
    );
  });

  it("lanza con un teléfono del emisor no textual", () => {
    expect(() =>
      buildInvoicePdfData(invoice({ issuer_snapshot: { ...ISSUER, phone: 600000000 } }), [LINE]),
    ).toThrow(/issuer_snapshot no válido/);
  });
});

describe("invoicePdfFileName e invoicePdfTitle", () => {
  it("construyen el nombre del archivo y el título a partir del número", () => {
    expect(invoicePdfFileName("2026-0001")).toBe("factura-2026-0001.pdf");
    expect(invoicePdfTitle("2026-0001")).toBe("Factura 2026-0001");
  });

  it("admiten números de cinco o más cifras", () => {
    expect(invoicePdfFileName("2026-10000")).toBe("factura-2026-10000.pdf");
    expect(invoicePdfTitle("2026-10000")).toBe("Factura 2026-10000");
  });

  it("coinciden con los que devuelve buildInvoicePdfData", () => {
    const data = build();
    expect(data.fileName).toBe(invoicePdfFileName(data.number));
    expect(data.title).toBe(invoicePdfTitle(data.number));
  });
});
