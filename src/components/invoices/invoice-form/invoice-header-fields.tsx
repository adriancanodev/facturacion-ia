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
import { formatIsoDate } from "@/lib/domain/date";
import { dueDateHintFromTermsText } from "@/lib/domain/invoice";
import type { InvoiceHeaderField } from "@/lib/domain/invoice-form";

export type InvoiceClientOption = {
  id: string;
  name: string;
  tax_id: string;
};

export const INVOICE_HEADER_FIELD_LABELS: Record<InvoiceHeaderField, string> = {
  client_id: "Cliente",
  payment_terms_days: "Plazo de pago",
  ...SHARED_HEADER_FIELD_LABELS,
};

type InvoiceHeaderFieldsProps = DocumentHeaderSlotProps<InvoiceHeaderField> & {
  clients: readonly InvoiceClientOption[];
  today: string;
};

export function InvoiceHeaderFields({
  header,
  serverIrpfRate,
  clients,
  today,
  fieldErrors,
  ids,
  onChange,
}: InvoiceHeaderFieldsProps) {
  const termsFieldProps = headerFieldProps("payment_terms_days", fieldErrors, ids);
  const dueDateHint = dueDateHintFromTermsText(today, header.payment_terms_days);
  const hintId = `${ids.header("payment_terms_days")}-hint`;
  const describedByIds: string[] = [];
  if (dueDateHint !== null) describedByIds.push(hintId);
  if (termsFieldProps["aria-describedby"]) describedByIds.push(termsFieldProps["aria-describedby"]);
  const termsDescribedBy = describedByIds.length > 0 ? describedByIds.join(" ") : undefined;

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
        <label htmlFor={ids.header("payment_terms_days")} className={labelClassName}>
          Plazo de pago (días) <RequiredMark />
        </label>
        <input
          {...termsFieldProps}
          aria-describedby={termsDescribedBy}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={header.payment_terms_days}
          onChange={(event) => onChange("payment_terms_days", event.target.value)}
          aria-required="true"
          className={`${inputClassName} tabular-nums`}
        />
        {dueDateHint !== null && (
          <p id={hintId} className="text-sm text-zinc-600 dark:text-zinc-400">
            Si la emites hoy, vencerá el {formatIsoDate(dueDateHint)}.
          </p>
        )}
        <HeaderFieldError field="payment_terms_days" fieldErrors={fieldErrors} ids={ids} />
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
