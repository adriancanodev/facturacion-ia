import { expect, test, type Page } from "@playwright/test";
import { endDemo, randomValidNif, startDemo, uniqueSuffix } from "./helpers";

test.beforeEach(async ({ page }) => {
  await startDemo(page);
});

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

async function fillClientForm(page: Page, client: { name: string; taxId: string }) {
  await page.getByLabel(/^Nombre o razón social/).fill(client.name);
  await page.getByLabel(/^NIF\/CIF/).fill(client.taxId);
  await page.getByLabel(/^Dirección/).fill("Calle de las Pruebas 1, 28001 Madrid");
}

test("clientes: alta con NIF válido, error con NIF no válido y búsqueda", async ({ page }) => {
  const suffix = uniqueSuffix();
  const clientName = `Cliente E2E ${suffix}`;

  // Alta con un NIF válido: vuelve al listado y el cliente aparece en la tabla.
  await page.getByRole("navigation", { name: "Secciones" }).getByRole("link", { name: "Clientes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Clientes" })).toBeVisible();
  await page.getByRole("link", { name: "Nuevo cliente" }).click();
  await fillClientForm(page, { name: clientName, taxId: randomValidNif() });
  await page.getByRole("button", { name: "Crear cliente" }).click();

  await expect(page).toHaveURL((url) => url.pathname === "/clientes");
  await expect(page.getByRole("rowheader", { name: clientName })).toBeVisible();

  // Alta con un NIF no válido: se queda en el formulario con el error en español.
  await page.getByRole("link", { name: "Nuevo cliente" }).click();
  await fillClientForm(page, { name: `Cliente NIF erróneo ${suffix}`, taxId: "1234" });
  await page.getByRole("button", { name: "Crear cliente" }).click();

  const taxIdInput = page.getByLabel(/^NIF\/CIF/);
  await expect(taxIdInput).toHaveAttribute("aria-invalid", "true");
  await expect(taxIdInput).toHaveAccessibleDescription(/El NIF\/CIF no tiene un formato válido/);
  await expect(page).toHaveURL((url) => url.pathname === "/clientes/nuevo");

  // Búsqueda: con el sufijo único solo debe salir el cliente creado.
  await page.getByRole("link", { name: "Cancelar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Clientes" })).toBeVisible();
  await page.getByRole("searchbox", { name: /Buscar clientes/ }).fill(suffix);
  await page.getByRole("button", { name: "Buscar" }).click();

  await expect(page).toHaveURL((url) => url.searchParams.get("q") === suffix);
  await expect(page.getByRole("rowheader", { name: clientName })).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveCount(1);
});
