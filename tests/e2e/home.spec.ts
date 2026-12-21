import { expect, test } from "@playwright/test";

test.describe("Página inicial de FluxReservas", () => {
  test("carga correctamente, muestra el contenido principal y no genera errores críticos", async ({
    page,
  }) => {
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

    const response = await page.goto("/");
    expect(response?.status()).toBe(200);

    await expect(page).toHaveTitle(/FluxReservas/i);
    await expect(
      page.getByRole("heading", { name: "FluxReservas", level: 1 })
    ).toBeVisible();
    await expect(
      page.getByText("Entrega Técnica 0 — Base inicial verificada")
    ).toBeVisible();
    await expect(
      page.getByText("Módulos de dominio preparados")
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
