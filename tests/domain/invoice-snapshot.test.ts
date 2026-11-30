import { describe, expect, it } from "vitest";

import { clientSnapshotSchema, issuerSnapshotSchema } from "@/lib/domain/invoice-snapshot";

const CLIENT = { name: "Cliente S.L.", tax_id: "B87654321", address: "Calle Mayor 1", email: null };
const ISSUER = { ...CLIENT, phone: null };

describe("clientSnapshotSchema", () => {
  it("acepta el snapshot que escribe issue_invoice()", () => {
    expect(clientSnapshotSchema.parse({ ...CLIENT, email: "a@b.es" })).toEqual({
      ...CLIENT,
      email: "a@b.es",
    });
  });

  it("normaliza el email vacío o ausente a null", () => {
    expect(clientSnapshotSchema.parse({ ...CLIENT, email: " " }).email).toBeNull();
    const { email: _email, ...withoutEmail } = CLIENT;
    expect(clientSnapshotSchema.parse(withoutEmail).email).toBeNull();
  });

  it.each(["name", "tax_id", "address"] as const)("rechaza %s vacío o ausente", (field) => {
    expect(clientSnapshotSchema.safeParse({ ...CLIENT, [field]: "" }).success).toBe(false);
    const { [field]: _removed, ...rest } = CLIENT;
    expect(clientSnapshotSchema.safeParse(rest).success).toBe(false);
  });

  it("rechaza tipos incorrectos", () => {
    expect(clientSnapshotSchema.safeParse({ ...CLIENT, tax_id: 1 }).success).toBe(false);
    expect(clientSnapshotSchema.safeParse(null).success).toBe(false);
  });
});

describe("issuerSnapshotSchema", () => {
  it("acepta el snapshot con teléfono y lo recorta", () => {
    expect(issuerSnapshotSchema.parse({ ...ISSUER, phone: " 600000000 " }).phone).toBe(
      "600000000",
    );
  });

  it("normaliza el teléfono vacío o ausente a null", () => {
    expect(issuerSnapshotSchema.parse({ ...ISSUER, phone: "" }).phone).toBeNull();
    const { phone: _phone, ...withoutPhone } = ISSUER;
    expect(issuerSnapshotSchema.parse(withoutPhone).phone).toBeNull();
  });

  it("rechaza un teléfono no textual", () => {
    expect(issuerSnapshotSchema.safeParse({ ...ISSUER, phone: 600000000 }).success).toBe(false);
  });
});
