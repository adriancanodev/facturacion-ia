import type { DocumentHeaderSlotProps } from "@/components/documents/document-form/document-form";
import {
  HeaderFieldError,
  IrpfRateField,
  NotesField,
  headerFieldProps,
} from "@/components/documents/document-form/header-fields";
import { RequiredMark } from "@/components/documents/document-form/required-mark";
import {
  SHARED_HEADER_FIELD_LABELS,
  inputClassName,
  labelClassName,
} from "@/components/documents/document-form/styles";
import type { QuoteHeaderField } from "@/lib/domain/quote-form";

export type QuoteClientOption = {
  id: string;
  name: string;
  tax_id: string;
};

export const QUOTE_HEADER_FIELD_LABELS: Record<QuoteHeaderField, string> = {
  client_id: "Cliente",
  issue_date: "Fecha de emisión",
  valid_until: "Válido hasta",
  ...SHARED_HEADER_FIELD_LABELS,
};

type QuoteHeaderFieldsProps = DocumentHeaderSlotProps<QuoteHeaderField> & {
  clients: readonly QuoteClientOption[];
};

export function QuoteHeaderFields({
  header,
  serverIrpfRate,
  clients,
  fieldErrors,
  ids,
  onChange,
}: QuoteHeaderFieldsProps) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor={ids.header("client_id")} className={labelClassName}>
          Cliente <RequiredMark />
        </label>
        <select
          {...headerFieldProps("client_id", fieldErrors, ids)}
          value={header.client_id}
          onChange={(event) => onChange("client_id", event.target.value)}
          aria-required="true"
          className={inputClassName}
        >
          <option value="">Selecciona un cliente</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name} ({client.tax_id})
            </option>
          ))}
        </select>
        <HeaderFieldError field="client_id" fieldErrors={fieldErrors} ids={ids} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.header("issue_date")} className={labelClassName}>
          Fecha de emisión <RequiredMark />
        </label>
        <input
          {...headerFieldProps("issue_date", fieldErrors, ids)}
          type="date"
          value={header.issue_date}
          onChange={(event) => onChange("issue_date", event.target.value)}
          aria-required="true"
          className={inputClassName}
        />
        <HeaderFieldError field="issue_date" fieldErrors={fieldErrors} ids={ids} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={ids.header("valid_until")} className={labelClassName}>
          Válido hasta
        </label>
        <input
          {...headerFieldProps("valid_until", fieldErrors, ids)}
          type="date"
          value={header.valid_until}
          min={header.issue_date || undefined}
          onChange={(event) => onChange("valid_until", event.target.value)}
          className={inputClassName}
        />
        <HeaderFieldError field="valid_until" fieldErrors={fieldErrors} ids={ids} />
      </div>

      <IrpfRateField
        value={header.irpf_rate}
        serverValue={serverIrpfRate}
        fieldErrors={fieldErrors}
        ids={ids}
        onChange={(value) => onChange("irpf_rate", value)}
      />

      <NotesField
        value={header.notes}
        fieldErrors={fieldErrors}
        ids={ids}
        onChange={(value) => onChange("notes", value)}
      />
    </div>
  );
}
