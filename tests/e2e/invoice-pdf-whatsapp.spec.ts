import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { endDemo, INVOICE_NUMBER_PATTERN, startDemo } from "./helpers";

test.beforeEach(async ({ page }) => {
  await startDemo(page);
});

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

const WHATSAPP_PREFIX = "https://wa.me/?text=";

test("PDF y WhatsApp: el borrador no tiene PDF y la factura emitida sí", async ({ page }) => {
  // Se emite el borrador del seed dentro del propio test: así la factura es
  // nueva, está en plazo y no depende de qué facturas del seed estén vencidas hoy.
  await page.goto("/facturas");
  await page.getByRole("link", { name: /^Borrador de factura para / }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Factura en borrador" })).toBeVisible();
  const invoiceUrl = new URL(page.url());

  // Borrador: la ficha no ofrece el PDF y la ruta responde 404.
  await expect(page.getByRole("link", { name: /^Descargar el PDF/ })).toHaveCount(0);
  const draftPdf = await page.request.get(`${invoiceUrl.pathname}/pdf`);
  expect(draftPdf.status()).toBe(404);

  await page.getByRole("button", { name: "Emitir" }).click();
  await page
    .getByRole("dialog", { name: "¿Emitir esta factura?" })
    .getByRole("button", { name: "Emitir" })
    .click();
  const issuedHeading = page.getByRole("heading", {
    level: 1,
    name: new RegExp(`^Factura ${INVOICE_NUMBER_PATTERN.source}$`),
  });
  await expect(issuedHeading).toBeVisible();
  const invoiceNumber = (await issuedHeading.innerText()).replace(/^Factura /, "");

  // PDF: se pulsa el enlace real, como haría el usuario. El nombre del archivo
  // viene del Content-Disposition del Route Handler, y el contenido debe ser un PDF.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: `Descargar el PDF de la factura ${invoiceNumber}` }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe(`factura-${invoiceNumber}.pdf`);
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^factura-${INVOICE_NUMBER_PATTERN.source}\\.pdf$`),
  );
  const pdfBytes = await readFile(await download.path());
  expect(pdfBytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");

  // WhatsApp: en Chromium de escritorio no hay Web Share con archivos, así que
  // queda el enlace wa.me (texto "Enviar por WhatsApp" o, si venciera, "Recordar pago").
  const whatsAppLink = page.getByRole("link", { name: /por WhatsApp/ });
  await expect(whatsAppLink).toBeVisible();
  const href = await whatsAppLink.getAttribute("href");
  expect(href).not.toBeNull();
  expect(href?.startsWith(WHATSAPP_PREFIX)).toBe(true);
  const message = decodeURIComponent((href ?? "").slice(WHATSAPP_PREFIX.length));
  expect(message).toContain(invoiceNumber);
});
