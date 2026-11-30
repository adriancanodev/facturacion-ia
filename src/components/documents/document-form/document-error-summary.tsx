import {
  DOCUMENT_LINE_FIELDS,
  type DocumentFieldErrors,
} from "@/lib/domain/document-form";
import type { EditorIds } from "./editor-ids";
import { LINE_FIELD_LABELS } from "./styles";
import type { EditorLine } from "./use-document-editor";

type ErrorSummaryItem = {
  key: string;
  message: string;
  targetId: string;
};

type ErrorSummaryIds<HeaderField extends string> = Pick<
  EditorIds<HeaderField>,
  "header" | "line" | "lines"
>;

type HeaderErrorSource<HeaderField extends string> = {
  fields: readonly HeaderField[];
  labels: Record<HeaderField, string>;
};

function buildErrorSummary<HeaderField extends string>(
  fieldErrors: DocumentFieldErrors<HeaderField>,
  header: HeaderErrorSource<HeaderField>,
  lines: readonly EditorLine[],
  ids: ErrorSummaryIds<HeaderField>,
): ErrorSummaryItem[] {
  const items: ErrorSummaryItem[] = [];

  for (const field of header.fields) {
    for (const [i, message] of (fieldErrors[field] ?? []).entries()) {
      items.push({
        key: `${field}-${i}`,
        message: `${header.labels[field]}: ${message}`,
        targetId: ids.header(field),
      });
    }
  }

  for (const [i, message] of (fieldErrors.lines ?? []).entries()) {
    items.push({ key: `lines-${i}`, message: `Líneas: ${message}`, targetId: ids.lines });
  }

  lines.forEach((line, index) => {
    const position = index + 1;
    for (const field of DOCUMENT_LINE_FIELDS) {
      for (const [i, message] of (line.errors[field] ?? []).entries()) {
        items.push({
          key: `${line.key}-${field}-${i}`,
          message: `Línea ${position}, ${LINE_FIELD_LABELS[field].toLowerCase()}: ${message}`,
          targetId: ids.line(line.key, field),
        });
      }
    }
    for (const [i, message] of (line.errors.line ?? []).entries()) {
      items.push({
        key: `${line.key}-line-${i}`,
        message: `Línea ${position}: ${message}`,
        targetId: ids.line(line.key, "description"),
      });
    }
  });

  return items;
}

type DocumentErrorSummaryProps<HeaderField extends string> = {
  formError: string | null;
  fieldErrors: DocumentFieldErrors<HeaderField>;
  headerFields: readonly HeaderField[];
  headerFieldLabels: Record<HeaderField, string>;
  lines: readonly EditorLine[];
  ids: ErrorSummaryIds<HeaderField>;
};

export function DocumentErrorSummary<HeaderField extends string>({
  formError,
  fieldErrors,
  headerFields,
  headerFieldLabels,
  lines,
  ids,
}: DocumentErrorSummaryProps<HeaderField>) {
  const errorSummary = buildErrorSummary(
    fieldErrors,
    { fields: headerFields, labels: headerFieldLabels },
    lines,
    ids,
  );
  if (!formError && errorSummary.length === 0) return null;

  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
    >
      <p className="font-medium">{formError ?? "No se ha podido guardar. Revisa estos datos:"}</p>
      {errorSummary.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {errorSummary.map((item) => (
            <li key={item.key}>
              <a
                href={`#${item.targetId}`}
                className="underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 dark:focus-visible:outline-red-300"
              >
                {item.message}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
