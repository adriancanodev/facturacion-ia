import { describe, expect, it } from "vitest";

import {
  INVOICE_DISPLAY_STATUS_LABELS,
  INVOICE_STATUSES,
  INVOICE_STATUS_LABELS,
  canTransitionInvoice,
  invoiceDisplayStatus,
  isInvoiceDeletable,
  isInvoiceEditable,
  isInvoiceStatus,
  isOverdue,
  nextInvoiceStatuses,
  parseInvoiceStatus,
  type InvoiceStatus,
} from "@/lib/domain/invoice-status";

const TODAY = "2026-11-30";
const YESTERDAY = "2026-11-29";
const TOMORROW = "2026-12-01";

const VALID_TRANSITIONS: Array<[InvoiceStatus, InvoiceStatus]> = [
  ["draft", "issued"],
  ["issued", "paid"],
];

describe("estados de factura", () => {
  it("son draft, issued y paid, en ese orden", () => {
    expect(INVOICE_STATUSES).toEqual(["draft", "issued", "paid"]);
  });

  it("tienen etiquetas en español", () => {
    expect(INVOICE_STATUS_LABELS).toEqual({
      draft: "Borrador",
      issued: "Emitida",
      paid: "Cobrada",
    });
  });
});

describe("canTransitionInvoice", () => {
  it.each(VALID_TRANSITIONS)("permite %s → %s", (from, to) => {
    expect(canTransitionInvoice(from, to)).toBe(true);
  });

  // Todas las demás combinaciones son inválidas: saltar de borrador a cobrada,
  // quedarse en el mismo estado y volver atrás (cobrada es definitivo, D-B26).
  const invalidTransitions = INVOICE_STATUSES.flatMap((from) =>
    INVOICE_STATUSES.map((to): [InvoiceStatus, InvoiceStatus] => [from, to]),
  ).filter(([from, to]) => !VALID_TRANSITIONS.some(([f, t]) => f === from && t === to));

  it("hay 7 transiciones inválidas de 9 posibles", () => {
    expect(invalidTransitions).toHaveLength(7);
  });

  it.each(invalidTransitions)("no permite %s → %s", (from, to) => {
    expect(canTransitionInvoice(from, to)).toBe(false);
  });
});

describe("nextInvoiceStatuses", () => {
  it("borrador → emitida → cobrada, y cobrada no tiene siguiente", () => {
    expect(nextInvoiceStatuses("draft")).toEqual(["issued"]);
    expect(nextInvoiceStatuses("issued")).toEqual(["paid"]);
    expect(nextInvoiceStatuses("paid")).toEqual([]);
  });

  it("coincide con canTransitionInvoice", () => {
    for (const from of INVOICE_STATUSES) {
      for (const to of INVOICE_STATUSES) {
        expect(nextInvoiceStatuses(from).includes(to)).toBe(canTransitionInvoice(from, to));
      }
    }
  });
});

describe("isInvoiceEditable / isInvoiceDeletable", () => {
  it.each([
    ["draft", true],
    ["issued", false],
    ["paid", false],
  ] as const)("%s → %s", (status, expected) => {
    expect(isInvoiceEditable(status)).toBe(expected);
    expect(isInvoiceDeletable(status)).toBe(expected);
  });
});

describe("isInvoiceStatus / parseInvoiceStatus", () => {
  it.each(INVOICE_STATUSES)("acepta %s", (status) => {
    expect(isInvoiceStatus(status)).toBe(true);
    expect(parseInvoiceStatus(status)).toBe(status);
  });

  it.each(["", "overdue", "sent", "accepted", "Draft", " paid"])("rechaza %j", (value) => {
    expect(isInvoiceStatus(value)).toBe(false);
    expect(() => parseInvoiceStatus(value)).toThrow(/estado de factura no válido/);
  });
});

describe("isOverdue", () => {
  it("emitida que vencía ayer: vencida", () => {
    expect(isOverdue("issued", YESTERDAY, TODAY)).toBe(true);
  });

  it("emitida que vence hoy: todavía no vencida", () => {
    expect(isOverdue("issued", TODAY, TODAY)).toBe(false);
  });

  it("emitida que vence mañana: no vencida", () => {
    expect(isOverdue("issued", TOMORROW, TODAY)).toBe(false);
  });

  it("compara fechas en el cambio de mes y de año", () => {
    expect(isOverdue("issued", "2026-12-31", "2027-01-01")).toBe(true);
    expect(isOverdue("issued", "2026-09-30", "2026-10-01")).toBe(true);
  });

  it("una cobrada nunca está vencida", () => {
    expect(isOverdue("paid", YESTERDAY, TODAY)).toBe(false);
    expect(isOverdue("paid", "2000-01-01", TODAY)).toBe(false);
  });

  it("un borrador nunca está vencido", () => {
    expect(isOverdue("draft", null, TODAY)).toBe(false);
    expect(isOverdue("draft", YESTERDAY, TODAY)).toBe(false);
  });

  it("sin fecha de vencimiento no está vencida", () => {
    expect(isOverdue("issued", null, TODAY)).toBe(false);
  });

  it("lanza RangeError con fechas no válidas en una emitida", () => {
    expect(() => isOverdue("issued", "29/11/2026", TODAY)).toThrow(RangeError);
    expect(() => isOverdue("issued", YESTERDAY, "")).toThrow(RangeError);
    expect(() => isOverdue("issued", "2026-02-30", TODAY)).toThrow(RangeError);
  });
});

describe("invoiceDisplayStatus", () => {
  it("una emitida vencida se muestra como Vencida", () => {
    const status = invoiceDisplayStatus("issued", YESTERDAY, TODAY);
    expect(status).toBe("overdue");
    expect(INVOICE_DISPLAY_STATUS_LABELS[status]).toBe("Vencida");
  });

  it("una emitida en plazo se muestra como Emitida", () => {
    const status = invoiceDisplayStatus("issued", TODAY, TODAY);
    expect(status).toBe("issued");
    expect(INVOICE_DISPLAY_STATUS_LABELS[status]).toBe("Emitida");
  });

  it("borrador y cobrada se muestran tal cual", () => {
    expect(invoiceDisplayStatus("draft", null, TODAY)).toBe("draft");
    expect(invoiceDisplayStatus("paid", YESTERDAY, TODAY)).toBe("paid");
  });

  it("las etiquetas a mostrar incluyen las guardadas más Vencida", () => {
    expect(INVOICE_DISPLAY_STATUS_LABELS).toEqual({
      draft: "Borrador",
      issued: "Emitida",
      paid: "Cobrada",
      overdue: "Vencida",
    });
  });
});
