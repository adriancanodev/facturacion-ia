import { buildIrpfRateOptions } from "@/lib/domain/document-irpf";
import type { DocumentFieldErrors } from "@/lib/domain/document-form";
import { DOCUMENT_NOTES_MAX_LENGTH } from "@/lib/domain/document-lines";
import type { EditorIds } from "./editor-ids";
import { errorTextClassName, inputClassName, labelClassName } from "./styles";
import type { DocumentSharedHeaderField } from "./types";

type HeaderIds<HeaderField extends string> = Pick<EditorIds<HeaderField>, "header" | "headerError">;

export function headerFieldProps<HeaderField extends string>(
  field: HeaderField,
  fieldErrors: DocumentFieldErrors<HeaderField>,
  ids: HeaderIds<HeaderField>,
) {
  const hasError = Boolean(fieldErrors[field]);
  return {
    id: ids.header(field),
    name: field,
    "aria-invalid": hasError ? true : undefined,
    "aria-describedby": hasError ? ids.headerError(field) : undefined,
  };
}

type HeaderFieldErrorProps<HeaderField extends string> = {
  field: HeaderField;
  fieldErrors: DocumentFieldErrors<HeaderField>;
  ids: HeaderIds<HeaderField>;
};

export function HeaderFieldError<HeaderField extends string>({
  field,
  fieldErrors,
  ids,
}: HeaderFieldErrorProps<HeaderField>) {
  const errors = fieldErrors[field];
  if (!errors) return null;
  return (
    <p id={ids.headerError(field)} className={errorTextClassName}>
      {errors.join(" ")}
    </p>
  );
}

type SharedHeaderFieldProps = {
  value: string;
  fieldErrors: DocumentFieldErrors<DocumentSharedHeaderField>;
  ids: HeaderIds<DocumentSharedHeaderField>;
  onChange: (value: string) => void;
};

type IrpfRateFieldProps = SharedHeaderFieldProps & {
  serverValue: string;
};

export function IrpfRateField({ value, serverValue, fieldErrors, ids, onChange }: IrpfRateFieldProps) {
  const irpf = buildIrpfRateOptions(value);
  const irpfOptions = [...new Set([...buildIrpfRateOptions(serverValue).options, ...irpf.options])];

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={ids.header("irpf_rate")} className={labelClassName}>
        Retención de IRPF
      </label>
      <select
        {...headerFieldProps("irpf_rate", fieldErrors, ids)}
        value={irpf.selected}
        onChange={(event) => onChange(event.target.value)}
        className={inputClassName}
      >
        {irpfOptions.map((option) => (
          <option key={option} value={option}>
            {option} %
          </option>
        ))}
      </select>
      <HeaderFieldError field="irpf_rate" fieldErrors={fieldErrors} ids={ids} />
    </div>
  );
}

export function NotesField({ value, fieldErrors, ids, onChange }: SharedHeaderFieldProps) {
  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <label htmlFor={ids.header("notes")} className={labelClassName}>
        Notas
      </label>
      <textarea
        {...headerFieldProps("notes", fieldErrors, ids)}
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={DOCUMENT_NOTES_MAX_LENGTH}
        className={inputClassName}
      />
      <HeaderFieldError field="notes" fieldErrors={fieldErrors} ids={ids} />
    </div>
  );
}
