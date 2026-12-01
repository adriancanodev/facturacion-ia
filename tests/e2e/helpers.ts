import { expect, type Page } from "@playwright/test";

const NIF_CONTROL_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

function isLandingPage(url: URL): boolean {
  return url.pathname === "/";
}

export async function startDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Probar la demo" }).click();

  const startError = page.getByRole("main").getByRole("alert");
  await Promise.race([
    page.waitForURL((url) => url.pathname === "/dashboard"),
    startError.waitFor(),
  ]);
  if (await startError.isVisible()) {
    throw new Error(`No se ha podido crear la demo: ${await startError.innerText()}`);
  }
  await expect(page.getByRole("heading", { level: 1, name: "Panel" })).toBeVisible();
}

export async function endDemo(page: Page): Promise<void> {
  if (page.isClosed()) return;

  await page.goto("/dashboard");
  if (isLandingPage(new URL(page.url()))) return;

  await page.getByRole("button", { name: "Salir" }).click();
  await page.waitForURL(isLandingPage);
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function randomValidNif(): string {
  const digits = Math.floor(Math.random() * 100_000_000);
  return `${String(digits).padStart(8, "0")}${NIF_CONTROL_LETTERS[digits % 23]}`;
}

export function euroTextToCents(text: string): number {
  const match = /(-?)([\d.]+),(\d{2})\s*€/.exec(text);
  if (!match) throw new Error(`Importe con formato inesperado: ${JSON.stringify(text)}`);
  const cents = Number(match[2].replaceAll(".", "")) * 100 + Number(match[3]);
  return match[1] === "-" ? -cents : cents;
}

export const INVOICE_NUMBER_PATTERN = /\d{4}-\d{4,}/;
