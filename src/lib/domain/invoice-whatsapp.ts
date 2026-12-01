export const WHATSAPP_SHARE_URL = "https://wa.me/?text=";

export type InvoiceWhatsAppMessageInput = {
  invoiceNumber: string;
  clientName: string;
  formattedTotal: string;
  formattedDueDate: string;
  isOverdue: boolean;
};

function requireText(value: string, name: string): string {
  const trimmed = value.trim();
  if (trimmed === "") {
    throw new Error(`buildInvoiceWhatsAppMessage: ${name} no puede estar vacío.`);
  }
  return trimmed;
}

export function buildInvoiceWhatsAppMessage(input: InvoiceWhatsAppMessageInput): string {
  const number = requireText(input.invoiceNumber, "el número de factura");
  const client = requireText(input.clientName, "el nombre del cliente");
  const total = requireText(input.formattedTotal, "el total");
  const dueDate = requireText(input.formattedDueDate, "la fecha de vencimiento");

  if (input.isOverdue) {
    return (
      `Hola, ${client}: te recuerdo que la factura ${number}, por importe de ${total}, ` +
      `venció el ${dueDate} y sigue pendiente de pago. ` +
      "¿Podrías confirmarme cuándo se realizará el pago? Gracias."
    );
  }

  return (
    `Hola, ${client}: te envío los datos de la factura ${number}, por importe de ${total}, ` +
    `con vencimiento el ${dueDate}. Gracias.`
  );
}

export function buildWhatsAppUrl(message: string): string {
  if (message.trim() === "") {
    throw new Error("buildWhatsAppUrl: el mensaje no puede estar vacío.");
  }
  return `${WHATSAPP_SHARE_URL}${encodeURIComponent(message)}`;
}
