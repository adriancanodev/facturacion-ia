import type {
  DocumentFieldErrors,
  DocumentLineErrors,
  DocumentLineFormValues,
} from "@/lib/domain/document-form";

export const DOCUMENT_SHARED_HEADER_FIELDS = ["irpf_rate", "notes"] as const;
export type DocumentSharedHeaderField = (typeof DOCUMENT_SHARED_HEADER_FIELDS)[number];

export type DocumentHeaderField<Field extends string> = Field | DocumentSharedHeaderField;

export type DocumentFormValues<Field extends string> = Record<
  DocumentHeaderField<Field>,
  string
> & {
  lines: DocumentLineFormValues[];
};

export type DocumentHeaderValues<Field extends string> = Omit<DocumentFormValues<Field>, "lines">;

export type DocumentFormState<Field extends string> = {
  fieldErrors: DocumentFieldErrors<DocumentHeaderField<Field>>;
  lineErrors: DocumentLineErrors[];
  formError: string | null;
  values: DocumentFormValues<Field>;
};

export type DocumentFormAction<Field extends string> = (
  prevState: DocumentFormState<Field>,
  formData: FormData,
) => Promise<DocumentFormState<Field>>;

export type DocumentFormMessages = {
  totalTooLarge: string;
};
