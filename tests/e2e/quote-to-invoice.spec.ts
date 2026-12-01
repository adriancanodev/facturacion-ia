import { expect, test, type Page } from "@playwright/test";
import { endDemo, startDemo, uniqueSuffix } from "./helpers";

test.beforeEach(async ({ page }) => {
  await startDemo(page);
});

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

type LineInput = { description: string; quantity: string; unitPrice: string; vatRate: string };

async function fillLine(page: Page, position: number, line: LineInput) {
  await page.getByLabel(new RegExp(`^Descripción de la línea ${position}`)).fill(line.description);
  await page.getByLabel(new RegExp(`^Cantidad de la línea ${position}`)).fill(line.quantity);
  await page.getByLabel(new RegExp(`^Precio unitario de la línea ${position}`)).fill(line.unitPrice);
  await page.getByLabel(`IVA de la línea ${position}`).selectOption(line.vatRate);
}

test("presupuesto → factura: crear con 2 líneas, enviar, aceptar y facturar", async ({ page }) => {
  const suffix = uniqueSuffix();

  await page.goto("/presupuestos/nuevo");
  await expect(page.getByRole("heading", { level: 1, name: "Nuevo presupuesto" })).toBeVisible();

  // El primer cliente del desplegable (índice 0 = "Selecciona un cliente").
  await page.getByLabel(/^Cliente/).selectOption({ index: 1 });
  await page.getByLabel("Retención de IRPF").selectOption("0");

  // Totales en vivo: los importes salen de los datos que mete el propio test,
  // no del seed ni de la fecha. 2 × 100 € al 21 % = 242,00 €.
  const liveSummary = page.getByRole("region", { name: "Resumen" });
  await expect(liveSummary).toContainText("Completa la cantidad y el precio");

  await fillLine(page, 1, {
    description: `Servicio E2E ${suffix}`,
    quantity: "2",
    unitPrice: "100",
    vatRate: "21",
  });
  await expect(liveSummary).toContainText(/Total\s*242,00\s€/);

  // + 1 × 50 € al 10 % = 55,00 € → 297,00 €.
  await page.getByRole("button", { name: "Añadir línea" }).click();
  await fillLine(page, 2, {
    description: `Material E2E ${suffix}`,
    quantity: "1",
    unitPrice: "50",
    vatRate: "10",
  });
  await expect(liveSummary).toContainText(/Total\s*297,00\s€/);

  await page.getByRole("button", { name: "Crear presupuesto" }).click();

  const quoteHeading = page.getByRole("heading", { level: 1, name: /^Presupuesto P-\d{4}-\d{4,}$/ });
  await expect(quoteHeading).toBeVisible();
  const quoteUrl = page.url();

  // Enviado → aceptado: cada acción revalida la ficha y cambia los botones disponibles.
  await page.getByRole("button", { name: "Marcar como enviado" }).click();
  await page.getByRole("button", { name: "Marcar como aceptado" }).click();
  await expect(page.getByRole("button", { name: "Marcar como aceptado" })).toBeHidden();

  await page.getByRole("button", { name: "Crear factura" }).click();
  await expect(page).toHaveURL(/\/facturas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: "Factura en borrador" })).toBeVisible();

  // De vuelta en el presupuesto, ya no se ofrece crear otra: se enlaza la factura.
  await page.goto(quoteUrl);
  await expect(quoteHeading).toBeVisible();
  await expect(page.getByRole("link", { name: /^Ver factura/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear factura" })).toBeHidden();
});
