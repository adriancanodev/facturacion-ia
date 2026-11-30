"use client";

import { useActionState, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { initialInvoiceActionState, type InvoiceActionState } from "@/lib/invoices/types";

type InvoiceAction = (
  prevState: InvoiceActionState,
  formData: FormData,
) => Promise<InvoiceActionState>;

type InvoiceActionsProps = {
  invoiceNumber: string | null;
  issueAction: InvoiceAction | null;
  markPaidAction: InvoiceAction | null;
  deleteAction: InvoiceAction | null;
};

const primaryButtonClassName =
  "inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 dark:focus-visible:outline-zinc-100";

const dangerButtonClassName =
  "inline-flex h-11 items-center justify-center rounded-full border border-red-300 px-5 text-sm font-medium text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-950 dark:focus-visible:outline-red-300";

export function InvoiceActions({
  invoiceNumber,
  issueAction,
  markPaidAction,
  deleteAction,
}: InvoiceActionsProps) {
  if (issueAction === null && markPaidAction === null && deleteAction === null) return null;

  return (
    <section
      aria-label="Acciones de la factura"
      className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start"
    >
      {issueAction && (
        <ConfirmActionButton
          action={issueAction}
          label="Emitir"
          title="¿Emitir esta factura?"
          description="Se asignará el número correlativo y la fecha de hoy, y la factura ya no se podrá editar ni borrar."
          confirmLabel="Emitir"
          pendingLabel="Emitiendo…"
          buttonClassName={primaryButtonClassName}
        />
      )}
      {markPaidAction && (
        <ConfirmActionButton
          action={markPaidAction}
          label="Marcar como cobrada"
          title={
            invoiceNumber
              ? `¿Marcar la factura ${invoiceNumber} como cobrada?`
              : "¿Marcar esta factura como cobrada?"
          }
          description="Es un cambio definitivo: la factura no podrá volver a figurar como pendiente de cobro."
          confirmLabel="Marcar como cobrada"
          pendingLabel="Guardando…"
          buttonClassName={primaryButtonClassName}
        />
      )}
      {deleteAction && (
        <ConfirmActionButton
          action={deleteAction}
          label="Borrar"
          title="¿Borrar este borrador de factura?"
          description="Esta acción no se puede deshacer."
          confirmLabel="Borrar"
          pendingLabel="Borrando…"
          buttonClassName={dangerButtonClassName}
        />
      )}
    </section>
  );
}

type ConfirmActionButtonProps = {
  action: InvoiceAction;
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  buttonClassName: string;
};

function ConfirmActionButton({ label, buttonClassName, ...dialogProps }: ConfirmActionButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function handleClose() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={buttonClassName}
      >
        {label}
      </button>
      {open && (
        <ConfirmActionDialog
          {...dialogProps}
          confirmButtonClassName={buttonClassName}
          onClose={handleClose}
        />
      )}
    </>
  );
}

type ConfirmActionDialogProps = Omit<ConfirmActionButtonProps, "label" | "buttonClassName"> & {
  confirmButtonClassName: string;
  onClose: () => void;
};

function ConfirmActionDialog({
  action,
  title,
  description,
  confirmLabel,
  pendingLabel,
  confirmButtonClassName,
  onClose,
}: ConfirmActionDialogProps) {
  const [state, formAction, pending] = useActionState(action, initialInvoiceActionState);

  return (
    <ConfirmDialog
      open
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      pendingLabel={pendingLabel}
      pending={pending}
      error={state.error}
      formAction={formAction}
      onClose={onClose}
      confirmButtonClassName={confirmButtonClassName}
    />
  );
}
