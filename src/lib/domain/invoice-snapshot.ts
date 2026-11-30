import { z } from "zod";

const requiredText = z.string().trim().min(1);

const optionalText = z
  .string()
  .nullish()
  .transform((value) => {
    const trimmed = value?.trim() ?? "";
    return trimmed === "" ? null : trimmed;
  });

export const clientSnapshotSchema = z.object({
  name: requiredText,
  tax_id: requiredText,
  address: requiredText,
  email: optionalText,
});

export const issuerSnapshotSchema = z.object({
  name: requiredText,
  tax_id: requiredText,
  address: requiredText,
  email: optionalText,
  phone: optionalText,
});

export type ClientSnapshot = z.output<typeof clientSnapshotSchema>;
export type IssuerSnapshot = z.output<typeof issuerSnapshotSchema>;
