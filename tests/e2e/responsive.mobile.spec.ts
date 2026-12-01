import { expect, test, type Page } from "@playwright/test";
import { endDemo, startDemo } from "./helpers";

test.beforeEach(async ({ page }) => {
  await startDemo(page);
});

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

/** Sin scroll horizontal y con el menú de secciones visible. */
async function expectMobileLayout(page: Page) {
  await expect(page.getByRole("navigation", { name: "Secciones" })).toBeVisible();
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

/** En móvil los listados son tarjetas (<ul>) y la tabla de escritorio está oculta. */
async function expectCardsInsteadOfTable(page: Page) {
  const main = page.getByRole("main");
  await expect(main.getByRole("listitem").first()).toBeVisible();
  await expect(main.getByRole("table")).toBeHidden();
}

async function openSection(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("responsive: las páginas principales caben en móvil y muestran tarjetas", async ({ page }) => {
  // startDemo deja la página en el panel.
  await expect(page.getByRole("heading", { level: 1, name: "Panel" })).toBeVisible();
  await expectMobileLayout(page);

  await openSection(page, "Clientes");
  await expectCardsInsteadOfTable(page);
  await expectMobileLayout(page);

  await openSection(page, "Presupuestos");
  await expectCardsInsteadOfTable(page);
  await expectMobileLayout(page);

  await openSection(page, "Facturas");
  await expectCardsInsteadOfTable(page);
  await expectMobileLayout(page);

  // Ficha de una factura emitida o cobrada del seed: sus líneas también son tarjetas.
  await page.getByRole("link", { name: /^Factura \d{4}-\d{4,}$/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: /^Factura \d{4}-\d{4,}$/ })).toBeVisible();
  await expectCardsInsteadOfTable(page);
  await expectMobileLayout(page);
});
