export type InvoiceShareLabels = {
  linkText: string;
  linkAriaLabel: string;
  shareText: string;
  shareAriaLabel: string;
};

export function buildInvoiceShareLabels(
  invoiceNumber: string,
  isOverdue: boolean,
): InvoiceShareLabels {
  const number = invoiceNumber.trim();
  if (number === "") {
    throw new Error("buildInvoiceShareLabels: el número de factura no puede estar vacío.");
  }

  if (isOverdue) {
    return {
      linkText: "Recordar pago por WhatsApp",
      linkAriaLabel: `Recordar pago por WhatsApp de la factura ${number} (se abre en una pestaña nueva)`,
      shareText: "Recordar pago",
      shareAriaLabel: `Recordar pago de la factura ${number}, con el PDF adjunto`,
    };
  }

  return {
    linkText: "Enviar por WhatsApp",
    linkAriaLabel: `Enviar por WhatsApp la factura ${number} (se abre en una pestaña nueva)`,
    shareText: "Compartir factura",
    shareAriaLabel: `Compartir factura ${number}, con el PDF adjunto`,
  };
}

export function isShareCancellation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "AbortError"
  );
}

export type ShareCapability = boolean | null;

export type SharePdfStatus = "loading" | "ready" | "failed";

export type ShareButtonMode = "pending" | "link" | "share-preparing" | "share-ready";

export function resolveShareButtonMode(
  capability: ShareCapability,
  pdfStatus: SharePdfStatus,
): ShareButtonMode {
  if (capability === null) return "pending";
  if (!capability || pdfStatus === "failed") return "link";
  return pdfStatus === "ready" ? "share-ready" : "share-preparing";
}

export function isPdfContentType(contentType: string | null): boolean {
  if (contentType === null) return false;
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  return mediaType === "application/pdf";
}
