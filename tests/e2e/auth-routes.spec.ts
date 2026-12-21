import { expect, test, type Page } from "@playwright/test";

function attachErrorListeners(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  return { pageErrors, consoleErrors };
}

async function assertNoHorizontalOverflow(page: Page) {
  const hasHorizontalOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(hasHorizontalOverflow).toBe(false);
}

test.describe("Rutas de autenticación y protección de rutas", () => {
  test("/login carga con HTTP 200, campos visibles, sin errores ni desbordamiento", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);

    const response = await page.goto("/login");
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Iniciar sesión", level: 1 })
    ).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Iniciar sesión" })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("/registro carga con HTTP 200, campos visibles, sin errores ni desbordamiento", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);

    const response = await page.goto("/registro");
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Crear cuenta", level: 1 })
    ).toBeVisible();
    await expect(page.getByLabel("Nombre completo")).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Crear cuenta" })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("/recuperar-contrasena carga con HTTP 200, campos visibles, sin errores ni desbordamiento", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);

    const response = await page.goto("/recuperar-contrasena");
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Recuperar contraseña", level: 1 })
    ).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Enviar enlace de recuperación" })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("/dashboard sin sesión redirige a /login", async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Iniciar sesión", level: 1 })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("/onboarding sin sesión redirige a /login", async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);

    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Iniciar sesión", level: 1 })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
