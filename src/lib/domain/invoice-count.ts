function assertCount(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`El número de facturas debe ser un entero no negativo: ${count}`);
  }
}

export function formatInvoiceCount(count: number): string {
  assertCount(count);
  return count === 1 ? "1 factura" : `${count} facturas`;
}

export function formatUnpaidInvoiceCount(count: number): string {
  assertCount(count);
  return count === 1
    ? "1 factura emitida sin cobrar"
    : `${count} facturas emitidas sin cobrar`;
}
