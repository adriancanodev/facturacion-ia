import Link from "next/link";
import {
  startTransition,
  useActionState,
  useId,
  useLayoutEffect,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react";
import type { DocumentFieldErrors } from "@/lib/domain/document-form";
import { computeLiveDocumentTotals } from "@/lib/domain/document-live-totals";
import { DocumentErrorSummary } from "./document-error-summary";
import { DocumentLines } from "./document-lines";
import { DocumentLiveSummary } from "./document-live-summary";
import { buildEditorIds, type EditorIds } from "./editor-ids";
import { primaryButtonClassName, secondaryButtonClassName } from "./styles";
import type {
  DocumentFormAction,
  DocumentFormMessages,
  DocumentFormState,
  DocumentHeaderField,
  DocumentHeaderValues,
} from "./types";
import { useDocumentEditor } from "./use-document-editor";

export type DocumentHeaderSlotProps<Field extends string> = {
  header: DocumentHeaderValues<Field>;
  serverIrpfRate: string;
  fieldErrors: DocumentFieldErrors<DocumentHeaderField<Field>>;
  ids: Pick<EditorIds<DocumentHeaderField<Field>>, "header" | "headerError">;
  onChange: (field: DocumentHeaderField<Field>, value: string) => void;
};

export type DocumentFormProps<Field extends string> = {
  action: DocumentFormAction<Field>;
  initialState: DocumentFormState<Field>;
  headerFields: readonly DocumentHeaderField<Field>[];
  headerFieldLabels: Record<DocumentHeaderField<Field>, string>;
  messages: DocumentFormMessages;
  submitLabel: string;
  cancelHref: string;
  renderHeader: (props: DocumentHeaderSlotProps<Field>) => ReactNode;
};

export function DocumentForm<Field extends string>(props: DocumentFormProps<Field>) {
  const [resetCount, setResetCount] = useState(0);

  useLayoutEffect(() => {
    return () => {
      setResetCount((count) => count + 1);
    };
  }, []);

  return <DocumentFormEditor key={resetCount} {...props} />;
}

function DocumentFormEditor<Field extends string>({
  action,
  initialState,
  headerFields,
  headerFieldLabels,
  messages,
  submitLabel,
  cancelHref,
  renderHeader,
}: DocumentFormProps<Field>) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const { editor, setHeader, setLine, addLine, removeLine } = useDocumentEditor(
    initialState,
    state,
  );
  const idPrefix = useId();
  const ids = buildEditorIds<DocumentHeaderField<Field>>(idPrefix);

  const live = computeLiveDocumentTotals({
    irpf_rate: editor.header.irpf_rate,
    lines: editor.lines.map((line) => line.values),
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form
      action={formAction}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={pending || undefined}
      className="flex flex-col gap-6"
    >
      <DocumentErrorSummary
        formError={state.formError}
        fieldErrors={state.fieldErrors}
        headerFields={headerFields}
        headerFieldLabels={headerFieldLabels}
        lines={editor.lines}
        ids={ids}
      />

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Los campos marcados con <span aria-hidden="true">*</span>
        <span className="sr-only">asterisco</span> son obligatorios.
      </p>

      {renderHeader({
        header: editor.header,
        serverIrpfRate: state.values.irpf_rate,
        fieldErrors: state.fieldErrors,
        ids,
        onChange: setHeader,
      })}

      <DocumentLines
        lines={editor.lines}
        lineBases={live.lineBases}
        linesErrors={state.fieldErrors.lines}
        ids={ids}
        onChangeLine={setLine}
        onAddLine={addLine}
        onRemoveLine={removeLine}
      />

      <DocumentLiveSummary
        live={live}
        lineCount={editor.lines.length}
        totalTooLargeMessage={messages.totalTooLarge}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={secondaryButtonClassName}>
          Cancelar
        </Link>
        <button type="submit" disabled={pending} className={primaryButtonClassName}>
          {pending ? "Guardando…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
