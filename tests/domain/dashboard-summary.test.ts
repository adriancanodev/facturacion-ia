import { describe, expect, it } from "vitest";

import {
  OVERDUE_LIST_LIMIT,
  buildDashboardSummary,
  daysBetweenIsoDates,
  type DashboardInvoiceSource,
} from "@/lib/domain/dashboard-summary";

const TODAY = "2026-11-30";

const CLIENT = {
  name: "Cliente al Emitir S.L.",
  tax_id: "B87654321",
  address: "Calle Mayor 1, Madrid",
  email: null,
};

let counter = 0;

function invoice(overrides: Partial<DashboardInvoiceSource> = {}): DashboardInvoiceSource {
  counter += 1;
  return {
    id: `id-${counter}`,
    number: `2026-${String(counter).padStart(4, "0")}`,
    status: "issued",
    issue_date: "2026-11-10",
    due_date: "2026-12-10",
    subtotal: 100,
    total: 121,
    client_snapshot: CLIENT,
    ...overrides,
  };
}

function draft(overrides: Partial<DashboardInvoiceSource> = {}): DashboardInvoiceSource {
  return invoice({
    number: null,
    status: "draft",
    issue_date: null,
    due_date: null,
    client_snapshot: null,
    ...overrides,
  });
}

const ZERO = { cents: 0, formatted: "0,00 €", count: 0 };

describe("buildDashboardSummary", () => {
  describe("casos normales", () => {
    it("devuelve todo a 0 y la lista vacía sin facturas", () => {
      expect(buildDashboardSummary([], TODAY)).toEqual({
        billedThisMonth: ZERO,
        billedThisYear: ZERO,
        pending: ZERO,
        overdue: ZERO,
        overdueList: [],
      });
    });

    it("suma la base en facturado y el total en pendiente y vencidas", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ subtotal: 1000, total: 1210 }),
          invoice({ status: "paid", subtotal: 500, total: 605 }),
          invoice({ due_date: "2026-11-20", subtotal: 200, total: 242 }),
          invoice({
            issue_date: "2026-03-01",
            due_date: "2026-03-31",
            status: "paid",
            subtotal: 50,
            total: 60.5,
          }),
        ],
        TODAY,
      );

      expect(summary.billedThisMonth).toEqual({ cents: 170000, formatted: "1.700,00 €", count: 3 });
      expect(summary.billedThisYear).toEqual({ cents: 175000, formatted: "1.750,00 €", count: 4 });
      expect(summary.pending).toEqual({ cents: 145200, formatted: "1.452,00 €", count: 2 });
      expect(summary.overdue).toEqual({ cents: 24200, formatted: "242,00 €", count: 1 });
    });

    it("ignora los borradores en todo, aunque tengan importes y fechas", () => {
      const summary = buildDashboardSummary(
        [
          draft({ subtotal: 999, total: 999 }),
          draft({ issue_date: "2026-11-01", due_date: "2026-11-02", subtotal: 50, total: 50 }),
        ],
        TODAY,
      );

      expect(summary).toEqual({
        billedThisMonth: ZERO,
        billedThisYear: ZERO,
        pending: ZERO,
        overdue: ZERO,
        overdueList: [],
      });
    });

    it("no valida fechas, número ni snapshot de los borradores", () => {
      expect(() =>
        buildDashboardSummary(
          [draft({ issue_date: "basura", due_date: "2026-02-30", client_snapshot: { x: 1 } })],
          TODAY,
        ),
      ).not.toThrow();
    });

    it("cuenta las cobradas en facturado, pero no en pendiente ni en vencidas", () => {
      const summary = buildDashboardSummary(
        [invoice({ status: "paid", due_date: "2026-11-11", subtotal: 300, total: 363 })],
        TODAY,
      );

      expect(summary.billedThisMonth.cents).toBe(30000);
      expect(summary.billedThisYear.cents).toBe(30000);
      expect(summary.pending).toEqual(ZERO);
      expect(summary.overdue).toEqual(ZERO);
      expect(summary.overdueList).toEqual([]);
    });

    it("incluye las vencidas también en pendiente", () => {
      const summary = buildDashboardSummary(
        [invoice({ due_date: "2026-11-01", total: 10 }), invoice({ total: 20 })],
        TODAY,
      );

      expect(summary.pending).toMatchObject({ cents: 3000, count: 2 });
      expect(summary.overdue).toMatchObject({ cents: 1000, count: 1 });
    });

    it("no muta la entrada", () => {
      const input = [
        invoice({ due_date: "2026-11-02", number: "2026-0002" }),
        invoice({ due_date: "2026-11-01", number: "2026-0001" }),
        draft(),
      ];
      const snapshot = structuredClone(input);
      buildDashboardSummary(input, TODAY);
      expect(input).toEqual(snapshot);
    });
  });

  describe("límites de fecha", () => {
    it("el último día del mes anterior no cuenta en el mes, el primero del actual sí", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ issue_date: "2026-10-31", due_date: "2026-11-30", subtotal: 10 }),
          invoice({ issue_date: "2026-11-01", due_date: "2026-12-01", subtotal: 20 }),
        ],
        TODAY,
      );

      expect(summary.billedThisMonth).toMatchObject({ cents: 2000, count: 1 });
      expect(summary.billedThisYear).toMatchObject({ cents: 3000, count: 2 });
    });

    it("en el cambio de año, el mes y el año nuevos empiezan en 0", () => {
      const summary = buildDashboardSummary(
        [invoice({ issue_date: "2026-12-31", due_date: "2027-01-30", subtotal: 10, total: 12.1 })],
        "2027-01-01",
      );

      expect(summary.billedThisMonth).toEqual(ZERO);
      expect(summary.billedThisYear).toEqual(ZERO);
      expect(summary.pending).toMatchObject({ cents: 1210, count: 1 });
    });

    it("el 1 de enero cuenta en el mes y el año nuevos", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ issue_date: "2026-12-31", due_date: "2027-01-30", subtotal: 10 }),
          invoice({ issue_date: "2027-01-01", due_date: "2027-01-31", subtotal: 20 }),
        ],
        "2027-01-01",
      );

      expect(summary.billedThisMonth).toMatchObject({ cents: 2000, count: 1 });
      expect(summary.billedThisYear).toMatchObject({ cents: 2000, count: 1 });
    });

    it("el mismo mes de otro año no cuenta en el mes actual", () => {
      const summary = buildDashboardSummary(
        [invoice({ issue_date: "2025-11-15", due_date: "2025-12-15", status: "paid" })],
        TODAY,
      );

      expect(summary.billedThisMonth).toEqual(ZERO);
      expect(summary.billedThisYear).toEqual(ZERO);
    });

    it("acepta el 29 de febrero de un año bisiesto", () => {
      const summary = buildDashboardSummary(
        [invoice({ issue_date: "2028-02-29", due_date: "2028-02-29", subtotal: 10, total: 10 })],
        "2028-03-01",
      );

      expect(summary.billedThisYear).toMatchObject({ cents: 1000, count: 1 });
      expect(summary.billedThisMonth).toEqual(ZERO);
      expect(summary.overdueList).toEqual([
        expect.objectContaining({
          dueDate: "29/02/2028",
          daysOverdue: 1,
          daysOverdueLabel: "1 día",
        }),
      ]);
    });

    it("rechaza el 29 de febrero de un año no bisiesto", () => {
      expect(() =>
        buildDashboardSummary([invoice({ issue_date: "2027-02-29" })], "2027-03-01"),
      ).toThrow(/fecha de emisión/);
    });

    it("una factura que vence hoy no está vencida; una que venció ayer, sí", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ due_date: TODAY, number: "2026-0001", total: 10 }),
          invoice({ due_date: "2026-11-29", number: "2026-0002", total: 20 }),
        ],
        TODAY,
      );

      expect(summary.pending).toMatchObject({ cents: 3000, count: 2 });
      expect(summary.overdue).toMatchObject({ cents: 2000, count: 1 });
      expect(summary.overdueList.map((item) => item.number)).toEqual(["2026-0002"]);
      expect(summary.overdueList[0]).toMatchObject({ daysOverdue: 1, daysOverdueLabel: "1 día" });
    });
  });

  it("cuenta como pendientes y vencidas las emitidas de años anteriores", () => {
    const summary = buildDashboardSummary(
      [
        invoice({
          issue_date: "2024-05-10",
          due_date: "2024-06-09",
          number: "2024-0007",
          total: 100,
        }),
      ],
      TODAY,
    );

    expect(summary.billedThisYear).toEqual(ZERO);
    expect(summary.pending).toMatchObject({ cents: 10000, count: 1 });
    expect(summary.overdue).toMatchObject({ cents: 10000, count: 1 });
    expect(summary.overdueList[0]).toMatchObject({ number: "2024-0007", dueDate: "09/06/2024" });
  });

  describe("overdueList", () => {
    it("devuelve los datos formateados de cada vencida", () => {
      const summary = buildDashboardSummary(
        [
          invoice({
            id: "abc",
            number: "2026-0042",
            due_date: "2026-11-20",
            total: 1234.5,
            client_snapshot: { ...CLIENT, name: "  Acme S.A.  " },
          }),
        ],
        TODAY,
      );

      expect(summary.overdueList).toEqual([
        {
          id: "abc",
          number: "2026-0042",
          clientName: "Acme S.A.",
          dueDate: "20/11/2026",
          totalCents: 123450,
          total: "1.234,50 €",
          daysOverdue: 10,
          daysOverdueLabel: "10 días",
        },
      ]);
    });

    it("ordena por vencimiento ascendente, desempata por número y corta en 5", () => {
      const input = [
        invoice({ number: "2026-0010", due_date: "2026-11-25" }),
        invoice({ number: "2026-0003", due_date: "2026-11-01" }),
        invoice({ number: "2026-10000", due_date: "2026-10-15" }),
        invoice({ number: "2026-9999", due_date: "2026-10-15" }),
        invoice({ number: "2025-0500", due_date: "2026-10-15" }),
        invoice({ number: "2026-0001", due_date: "2026-11-29" }),
        invoice({ number: "2026-0002", due_date: "2026-09-01" }),
        invoice({ number: "2026-0004", due_date: TODAY }),
        invoice({ number: "2026-0005", due_date: "2026-08-01", status: "paid" }),
      ];

      const summary = buildDashboardSummary(input, TODAY);

      expect(OVERDUE_LIST_LIMIT).toBe(5);
      expect(summary.overdue.count).toBe(7);
      expect(summary.overdueList.map((item) => item.number)).toEqual([
        "2026-0002",
        "2025-0500",
        "2026-9999",
        "2026-10000",
        "2026-0003",
      ]);
      expect(summary.overdueList[0].daysOverdue).toBe(90);
    });

    it("con exactamente 5 vencidas las devuelve todas", () => {
      const input = Array.from({ length: 5 }, (_, index) =>
        invoice({ number: `2026-000${index + 1}`, due_date: `2026-11-0${index + 1}` }),
      );
      expect(buildDashboardSummary(input, TODAY).overdueList).toHaveLength(5);
    });
  });

  describe("céntimos", () => {
    it("suma 0,1 + 0,2 sin errores de coma flotante", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ subtotal: 0.1, total: 0.1, due_date: "2026-11-01" }),
          invoice({ subtotal: 0.2, total: 0.2, due_date: "2026-11-02" }),
        ],
        TODAY,
      );

      expect(summary.billedThisMonth).toEqual({ cents: 30, formatted: "0,30 €", count: 2 });
      expect(summary.pending.cents).toBe(30);
      expect(summary.overdue.formatted).toBe("0,30 €");
    });

    it("suma muchos importes con decimales de forma exacta", () => {
      const input = Array.from({ length: 10 }, () => invoice({ subtotal: 0.1, total: 1.01 }));
      const summary = buildDashboardSummary(input, TODAY);

      expect(summary.billedThisMonth.cents).toBe(100);
      expect(summary.pending.cents).toBe(1010);
    });

    it("suma importes grandes con exactitud", () => {
      const summary = buildDashboardSummary(
        [
          invoice({ subtotal: 9999999999.99, total: 9999999999.99 }),
          invoice({ subtotal: 9999999999.99, total: 9999999999.99 }),
        ],
        TODAY,
      );

      expect(summary.billedThisMonth).toEqual({
        cents: 1999999999998,
        formatted: "19.999.999.999,98 €",
        count: 2,
      });
      expect(summary.pending.cents).toBe(1999999999998);
    });

    it("lanza si un importe tiene más de 2 decimales", () => {
      expect(() => buildDashboardSummary([invoice({ subtotal: 0.123 })], TODAY)).toThrow(
        RangeError,
      );
    });
  });

  describe("errores", () => {
    it("lanza con un estado desconocido, también si sería un borrador", () => {
      expect(() => buildDashboardSummary([invoice({ status: "cancelled" })], TODAY)).toThrow(
        /estado de factura no válido/,
      );
      expect(() => buildDashboardSummary([invoice({ status: "Draft" })], TODAY)).toThrow(
        /estado de factura no válido/,
      );
    });

    it.each(["", "2026-13-01", "2026-02-30", "30/11/2026", "2026-11-30T10:00:00Z"])(
      "lanza si hoy no es una fecha válida (%j)",
      (today) => {
        expect(() => buildDashboardSummary([], today)).toThrow(/fecha de hoy no es válida/);
      },
    );

    it.each(["issued", "paid"])("lanza si una factura %s no tiene fecha de emisión", (status) => {
      expect(() => buildDashboardSummary([invoice({ status, issue_date: null })], TODAY)).toThrow(
        /fecha de emisión no válida/,
      );
    });

    it.each(["issued", "paid"])("lanza si una factura %s no tiene vencimiento", (status) => {
      expect(() => buildDashboardSummary([invoice({ status, due_date: null })], TODAY)).toThrow(
        /fecha de vencimiento no válida/,
      );
    });

    it("lanza si una fecha de una emitida no es válida", () => {
      expect(() => buildDashboardSummary([invoice({ due_date: "2026-11-31" })], TODAY)).toThrow(
        /fecha de vencimiento no válida/,
      );
    });

    it.each([null, "", "2026-1", "factura"])(
      "lanza si una vencida tiene un número no válido (%j)",
      (number) => {
        expect(() =>
          buildDashboardSummary([invoice({ number, due_date: "2026-11-01" })], TODAY),
        ).toThrow(/número no válido/);
      },
    );

    it.each([null, {}, { ...CLIENT, name: "   " }, "texto", { name: "Sin NIF" }])(
      "lanza si el client_snapshot de una vencida está corrupto (%j)",
      (snapshot) => {
        expect(() =>
          buildDashboardSummary(
            [invoice({ client_snapshot: snapshot, due_date: "2026-11-01" })],
            TODAY,
          ),
        ).toThrow(/client_snapshot no válido/);
      },
    );
  });
});

describe("daysBetweenIsoDates", () => {
  it.each([
    ["2026-11-30", "2026-11-30", 0],
    ["2026-11-29", "2026-11-30", 1],
    ["2026-11-30", "2026-11-29", -1],
    ["2026-12-31", "2027-01-01", 1],
    ["2028-02-28", "2028-03-01", 2],
    ["2027-02-28", "2027-03-01", 1],
    ["2026-01-01", "2027-01-01", 365],
    ["2028-01-01", "2029-01-01", 366],
    ["2000-02-28", "2000-03-01", 2],
    ["1900-02-28", "1900-03-01", 1],
    ["0001-01-01", "0002-01-01", 365],
    ["1970-01-01", "2026-11-30", 20787],
  ])("de %s a %s hay %i días", (from, to, expected) => {
    expect(daysBetweenIsoDates(from, to)).toBe(expected);
  });

  it("lanza con fechas no válidas", () => {
    expect(() => daysBetweenIsoDates("2026-02-30", "2026-03-01")).toThrow(RangeError);
    expect(() => daysBetweenIsoDates("2026-03-01", "hoy")).toThrow(RangeError);
  });
});
