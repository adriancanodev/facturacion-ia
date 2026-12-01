import { expect, test, type Page } from "@playwright/test";
import { endDemo, euroTextToCents, INVOICE_NUMBER_PATTERN, startDemo } from "./helpers";

test.beforeEach(async ({ page }) => {
  await startDemo(page);
});

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

type PendingSummary = { cents: number; count: number };

/**
 * Lee la tarjeta "Pendiente de cobro" del panel. Es un <dl>: el <dt> es la etiqueta
 * y los <dd> siguientes, el importe y el número de facturas sin cobrar.
 */
async function readPendingSummary(page: Page): Promise<PendingSummary> {
  await page.goto("/dashboard");
  const label = page.getByText("Pendiente de cobro", { exact: true });
  const amount = label.locator("xpath=following-sibling::dd[1]");
  const detail = label.locator("xpath=following-sibling::dd[2]");
  await expect(detail).toHaveText(/emitidas? sin cobrar$/);

  const countMatch = /^(\d+) facturas? emitidas? sin cobrar$/.exec(await detail.innerText());
  if (!countMatch) throw new Error("No se ha podido leer el número de facturas sin cobrar.");
  return { cents: euroTextToCents(await amount.innerText()), count: Number(countMatch[1]) };
}

async function readInvoiceTotalCents(page: Page): Promise<number> {
  const summary = page.getByRole("region", { name: "Resumen" });
  const match = /Total\s*([\d.]+,\d{2}\s€)/.exec(await summary.innerText());
  if (!match) throw new Error("No se ha podido leer el total de la factura.");
  return euroTextToCents(match[1]);
}

test("ciclo de la factura: emitir el borrador, cobrarla y verlo en el panel", async ({ page }) => {
  // Las aserciones comparan con lo leído al principio: no dependen de la fecha
  // ni de los importes del seed.
  const before = await readPendingSummary(page);

  await page.goto("/facturas");
  await page.getByRole("link", { name: /^Borrador de factura para / }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Factura en borrador" })).toBeVisible();
  const invoiceUrl = page.url();
  const invoiceTotal = await readInvoiceTotalCents(page);

  // Emitir, confirmando en el diálogo.
  await page.getByRole("button", { name: "Emitir" }).click();
  const issueDialog = page.getByRole("dialog", { name: "¿Emitir esta factura?" });
  await issueDialog.getByRole("button", { name: "Emitir" }).click();

  const issuedHeading = page.getByRole("heading", {
    level: 1,
    name: new RegExp(`^Factura ${INVOICE_NUMBER_PATTERN.source}$`),
  });
  await expect(issuedHeading).toBeVisible();
  await expect(page.getByRole("link", { name: /^Editar/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Borrar" })).toHaveCount(0);

  // Emitida y sin cobrar: el pendiente sube en su total y en una factura.
  const afterIssue = await readPendingSummary(page);
  expect(afterIssue).toEqual({ cents: before.cents + invoiceTotal, count: before.count + 1 });

  // Cobrar, confirmando en el diálogo.
  await page.goto(invoiceUrl);
  await page.getByRole("button", { name: "Marcar como cobrada" }).click();
  const paidDialog = page.getByRole("dialog", { name: /como cobrada\?$/ });
  await paidDialog.getByRole("button", { name: "Marcar como cobrada" }).click();
  await expect(page.getByRole("button", { name: "Marcar como cobrada" })).toHaveCount(0);

  // Cobrada: el pendiente vuelve a ser el del principio.
  const afterPaid = await readPendingSummary(page);
  expect(afterPaid).toEqual(before);
});
