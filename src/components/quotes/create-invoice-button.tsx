"use client";

import { useActionState } from "react";
import { initialInvoiceActionState, type InvoiceActionState } from "@/lib/invoices/types";

type CreateInvoiceAction = (
  prevState: InvoiceActionState,
  formData: FormData,
) => Promise<InvoiceActionState>;

const primaryButtonClassName =
  "inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100";

export function CreateInvoiceButton({ action }: { action: CreateInvoiceAction }) {
  const [state, formAction, pending] = useActionState(action, initialInvoiceActionState);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <button type="submit" disabled={pending} className={primaryButtonClassName}>
        {pending ? "Creando factura…" : "Crear factura"}
      </button>
      {state.error && (
        <p
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 sm:max-w-xs dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {state.error}
        </p>
      )}
    </form>
  );
}
