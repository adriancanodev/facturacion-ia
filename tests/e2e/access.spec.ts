import { expect, test } from "@playwright/test";
import { endDemo, startDemo } from "./helpers";

test.afterEach(async ({ page }) => {
  await endDemo(page);
});

test("acceso: entrar en la demo, salir y proteger las rutas privadas", async ({
  page,
  browser,
  baseURL,
}) => {
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1, name: "Panel" })).toBeVisible();

  await page.getByRole("button", { name: "Salir" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("button", { name: "Probar la demo" })).toBeVisible();

  // Un contexto nuevo no comparte cookies: sin sesión, el proxy redirige a la portada.
  // No crea ningún usuario.
  const anonymousContext = await browser.newContext({ baseURL });
  try {
    const anonymousPage = await anonymousContext.newPage();
    await anonymousPage.goto("/facturas");
    await expect(anonymousPage).toHaveURL((url) => url.pathname === "/");
    await expect(anonymousPage.getByRole("button", { name: "Probar la demo" })).toBeVisible();
  } finally {
    await anonymousContext.close();
  }
});
