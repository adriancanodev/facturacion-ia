import type { DocumentLineField } from "@/lib/domain/document-form";

export type EditorIds<HeaderField extends string> = {
  header: (field: HeaderField) => string;
  headerError: (field: HeaderField) => string;
  line: (key: string, field: DocumentLineField) => string;
  lineError: (key: string, field: DocumentLineField | "line") => string;
  lines: string;
  linesError: string;
  addLine: string;
};

export type LineEditorIds = Pick<
  EditorIds<string>,
  "line" | "lineError" | "lines" | "linesError" | "addLine"
>;

export function buildEditorIds<HeaderField extends string>(
  idPrefix: string,
): EditorIds<HeaderField> {
  return {
    header: (field) => `${idPrefix}-${field}`,
    headerError: (field) => `${idPrefix}-${field}-error`,
    line: (key, field) => `${idPrefix}-${key}-${field}`,
    lineError: (key, field) => `${idPrefix}-${key}-${field}-error`,
    lines: `${idPrefix}-lines`,
    linesError: `${idPrefix}-lines-error`,
    addLine: `${idPrefix}-add-line`,
  };
}
