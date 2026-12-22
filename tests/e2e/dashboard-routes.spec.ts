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

const PROTECTED_DASHBOARD_ROUTES = [
  "/dashboard/calendario",
  "/dashboard/reservas",
  "/dashboard/alojamiento",
  "/dashboard/unidades",
  "/dashboard/galeria",
] as const;

test.describe("Protección de rutas del panel de alojamiento", () => {
  for (const route of PROTECTED_DASHBOARD_ROUTES) {
    test(`${route} sin sesión redirige a /login`, async ({ page }) => {
      const { pageErrors, consoleErrors } = attachErrorListeners(page);

      await page.goto(route);
      await expect(page).toHaveURL(/\/login$/);
      await expect(
        page.getByRole("heading", { name: "Iniciar sesión", level: 1 })
      ).toBeVisible();

      await assertNoHorizontalOverflow(page);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    });
  }

  test("/dashboard/calendario en móvil (390x844) redirige sin sesión a /login sin desbordamiento", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors } = attachErrorListeners(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/dashboard/calendario");
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Iniciar sesión", level: 1 })
    ).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
