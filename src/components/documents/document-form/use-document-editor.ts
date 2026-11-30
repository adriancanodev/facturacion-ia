import { useReducer, useState } from "react";
import {
  emptyDocumentLineValues,
  type DocumentLineErrors,
  type DocumentLineField,
  type DocumentLineFormValues,
} from "@/lib/domain/document-form";
import { DOCUMENT_LINES_MAX } from "@/lib/domain/document-lines";
import type { DocumentFormState, DocumentHeaderField, DocumentHeaderValues } from "./types";

export type EditorLine = {
  key: string;
  values: DocumentLineFormValues;
  errors: DocumentLineErrors;
};

export type EditorState<Field extends string> = {
  header: DocumentHeaderValues<Field>;
  lines: EditorLine[];
  nextKey: number;
};

export type EditorAction<Field extends string> =
  | { type: "load"; state: DocumentFormState<Field> }
  | { type: "set_header"; field: DocumentHeaderField<Field>; value: string }
  | { type: "set_line"; key: string; field: DocumentLineField; value: string }
  | { type: "add_line" }
  | { type: "remove_line"; key: string };

export function lineKey(index: number): string {
  return `line-${index}`;
}

export function loadEditorState<Field extends string>(
  state: DocumentFormState<Field>,
  previous: EditorState<Field> | null,
): EditorState<Field> {
  const { lines: lineValues, ...header } = state.values;
  const sourceLines = lineValues.length > 0 ? lineValues : [emptyDocumentLineValues()];
  let nextKey = previous?.nextKey ?? 0;

  const lines = sourceLines.map((values, index) => {
    const key = previous?.lines[index]?.key ?? lineKey(nextKey++);
    return { key, values: { ...values }, errors: state.lineErrors[index] ?? {} };
  });

  return { header: { ...header }, lines, nextKey };
}

export function editorReducer<Field extends string>(
  state: EditorState<Field>,
  action: EditorAction<Field>,
): EditorState<Field> {
  switch (action.type) {
    case "load":
      return loadEditorState(action.state, state);
    case "set_header":
      return { ...state, header: { ...state.header, [action.field]: action.value } };
    case "set_line":
      return {
        ...state,
        lines: state.lines.map((line) =>
          line.key === action.key
            ? { ...line, values: { ...line.values, [action.field]: action.value } }
            : line,
        ),
      };
    case "add_line":
      if (state.lines.length >= DOCUMENT_LINES_MAX) return state;
      return {
        ...state,
        lines: [
          ...state.lines,
          { key: lineKey(state.nextKey), values: emptyDocumentLineValues(), errors: {} },
        ],
        nextKey: state.nextKey + 1,
      };
    case "remove_line":
      if (state.lines.length <= 1) return state;
      return { ...state, lines: state.lines.filter((line) => line.key !== action.key) };
  }
}

export function useDocumentEditor<Field extends string>(
  initialState: DocumentFormState<Field>,
  serverState: DocumentFormState<Field>,
) {
  const [editor, dispatch] = useReducer(
    editorReducer<Field>,
    initialState,
    (initial: DocumentFormState<Field>) => loadEditorState(initial, null),
  );

  const [loadedState, setLoadedState] = useState(serverState);
  if (serverState !== loadedState) {
    setLoadedState(serverState);
    dispatch({ type: "load", state: serverState });
  }

  function setHeader(field: DocumentHeaderField<Field>, value: string) {
    dispatch({ type: "set_header", field, value });
  }

  function setLine(key: string, field: DocumentLineField, value: string) {
    dispatch({ type: "set_line", key, field, value });
  }

  function addLine(): string {
    const key = lineKey(editor.nextKey);
    dispatch({ type: "add_line" });
    return key;
  }

  function removeLine(key: string) {
    dispatch({ type: "remove_line", key });
  }

  return { editor, setHeader, setLine, addLine, removeLine };
}
