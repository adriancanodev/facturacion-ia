import { describe, expect, it } from "vitest";

import {
  INVOICE_DB_ERROR_CODES,
  INVOICE_ERROR_MESSAGES,
  classifyInvoiceError,
  isOwnInvoiceError,
  type InvoiceErrorKind,
} from "@/lib/domain/invoice-errors";

const raise = (message: string) => ({ code: "P0001", message });

describe("classifyInvoiceError", () => {
  it.each([
    ["not_authenticated", "not_authenticated"],
    ["invoice_lines_required", "lines_required"],
    ["quote_not_accepted", "quote_not_accepted"],
    ["quote_already_invoiced", "quote_already_invoiced"],
    ["invoice_not_editable", "not_editable"],
    ["invoice_not_found", "not_found"],
    ["invoice_not_draft", "not_draft"],
    ["business_profile_required", "business_profile_required"],
    ["invoice_not_issued", "not_issued"],
    ["invoice_locked", "locked"],
    ["invoice_invalid_transition", "invalid_transition"],
    ["invoice_insert_not_draft", "unknown"],
  ] satisfies Array<[string, InvoiceErrorKind]>)("P0001 %s → %s", (message, kind) => {
    expect(classifyInvoiceError(raise(message))).toBe(kind);
  });

  it("cubre todos los códigos que lanza la BD", () => {
    for (const code of INVOICE_DB_ERROR_CODES) {
      expect(() => classifyInvoiceError(raise(code))).not.toThrow();
    }
    expect(INVOICE_DB_ERROR_CODES).toHaveLength(12);
  });

  it("el unique (quote_id) se traduce igual que quote_already_invoiced", () => {
    expect(
      classifyInvoiceError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "invoices_quote_id_key"',
      }),
    ).toBe("quote_already_invoiced");
  });

  it("otro unique distinto no se confunde con el del presupuesto", () => {
    expect(
      classifyInvoiceError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "invoices_user_id_number_key"',
      }),
    ).toBe("unknown");
  });

  it("la FK del cliente se traduce como cliente no válido", () => {
    expect(
      classifyInvoiceError({
        code: "23503",
        message:
          'insert or update on table "invoices" violates foreign key constraint "invoices_client_id_user_id_fkey"',
      }),
    ).toBe("invalid_client");
  });

  it("otra FK distinta es desconocida", () => {
    expect(
      classifyInvoiceError({
        code: "23503",
        message: 'violates foreign key constraint "invoices_quote_id_user_id_fkey"',
      }),
    ).toBe("unknown");
  });

  it("un P0001 con un mensaje que no es nuestro es desconocido", () => {
    expect(classifyInvoiceError(raise("Los datos demo solo se cargan en cuentas demo"))).toBe(
      "unknown",
    );
    expect(classifyInvoiceError(raise(""))).toBe("unknown");
  });

  it("el código debe coincidir exactamente (sin mayúsculas ni espacios)", () => {
    expect(classifyInvoiceError(raise("INVOICE_LOCKED"))).toBe("unknown");
    expect(classifyInvoiceError(raise(" invoice_locked"))).toBe("unknown");
  });

  it("un código propio con otro SQLSTATE no se interpreta", () => {
    expect(classifyInvoiceError({ code: "42501", message: "invoice_locked" })).toBe("unknown");
    expect(classifyInvoiceError({ code: "", message: "" })).toBe("unknown");
  });
});

describe("isOwnInvoiceError", () => {
  it("solo los P0001 con un código conocido son propios", () => {
    expect(isOwnInvoiceError(raise("invoice_locked"))).toBe(true);
    expect(isOwnInvoiceError(raise("otra cosa"))).toBe(false);
    expect(isOwnInvoiceError({ code: "23505", message: "invoice_locked" })).toBe(false);
  });
});

describe("INVOICE_ERROR_MESSAGES", () => {
  it("usa los textos acordados", () => {
    expect(INVOICE_ERROR_MESSAGES.quote_already_invoiced).toBe("Este presupuesto ya tiene factura.");
    expect(INVOICE_ERROR_MESSAGES.not_editable).toBe(
      "Esta factura ya está emitida y no se puede editar.",
    );
    expect(INVOICE_ERROR_MESSAGES.business_profile_required).toBe(
      "Completa los datos de tu empresa antes de emitir.",
    );
    expect(INVOICE_ERROR_MESSAGES.lines_required).toBe(
      "La factura debe tener entre 1 y 100 líneas.",
    );
  });

  it("ningún mensaje deja ver códigos internos", () => {
    for (const message of Object.values(INVOICE_ERROR_MESSAGES)) {
      expect(message).not.toMatch(/_|P0001|invoice|quote/);
      expect(message.endsWith(".")).toBe(true);
    }
  });
});
