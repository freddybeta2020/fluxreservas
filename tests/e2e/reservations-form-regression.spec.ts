import path from "node:path";
import { expect, test } from "@playwright/test";
import { build, type Plugin } from "esbuild";

async function buildReservationsManagerBrowserBundle(): Promise<string> {
  const repoRoot = process.cwd();

  const stubPlugin: Plugin = {
    name: "browser-test-stubs",
    setup(build) {
      build.onResolve({ filter: /^next\/navigation$/ }, () => ({
        path: "next/navigation",
        namespace: "stub-ns",
      }));
      build.onLoad({ filter: /^next\/navigation$/, namespace: "stub-ns" }, () => ({
        contents: `
          export function useRouter() {
            return { push() {}, refresh() {} };
          }
        `,
        loader: "js",
      }));

      build.onResolve({ filter: /^next\/link$/ }, () => ({
        path: "next/link",
        namespace: "stub-ns",
      }));
      build.onLoad({ filter: /^next\/link$/, namespace: "stub-ns" }, () => ({
        contents: `
          import { createElement } from "react";
          export default function Link({ href, children, ...props }) {
            return createElement("a", { href, ...props }, children);
          }
        `,
        loader: "js",
        resolveDir: repoRoot,
      }));

      build.onResolve(
        { filter: /^@\/modules\/reservations\/actions$/ },
        () => ({
          path: "reservations-actions-stub",
          namespace: "stub-ns",
        })
      );
      build.onLoad(
        { filter: /^reservations-actions-stub$/, namespace: "stub-ns" },
        () => ({
          contents: `
            export async function createPendingReservationAction(_prev, formData) {
              window.__actionCalls.create += 1;
              window.__lastFormData = Object.fromEntries(formData.entries());
              return window.__nextServerResult;
            }
            export async function confirmReservationAction() { return { success: "ok" }; }
            export async function cancelReservationAction() { return { success: "ok" }; }
            export async function rescheduleConfirmedReservationAction() { return { success: "ok" }; }
            export async function updateReservationAction() { return { success: "ok" }; }
          `,
          loader: "js",
        })
      );

      build.onResolve(
        { filter: /^@\/modules\/availability\/actions$/ },
        () => ({
          path: "availability-actions-stub",
          namespace: "stub-ns",
        })
      );
      build.onLoad(
        { filter: /^availability-actions-stub$/, namespace: "stub-ns" },
        () => ({
          contents: `
            export async function getUnitOccupanciesAction() {
              return { ok: true, occupancies: [] };
            }
          `,
          loader: "js",
        })
      );
    },
  };

  const entrySource = `
    import { createElement } from "react";
    import { createRoot } from "react-dom/client";
    import { ReservationsManager } from "@/app/(dashboard)/dashboard/reservas/reservations-manager";

    window.__actionCalls = { create: 0 };
    window.__nextServerResult = { error: "Error simulado del servidor" };

    const container = document.getElementById("root");
    createRoot(container).render(
      createElement(ReservationsManager, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2026-12-22",
        canEdit: true,
        subscriptionWarning: null,
        units: [
          {
            id: "unit-1",
            name: "Cabaña Roble",
            status: "active",
            capacity: 4,
            basePrice: "180000.00",
          },
        ],
        reservations: [],
      })
    );
  `;

  const result = await build({
    stdin: {
      contents: entrySource,
      resolveDir: repoRoot,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    alias: {
      "@": path.join(repoRoot, "src"),
    },
    plugins: [stubPlugin],
  });

  return result.outputFiles[0]?.text ?? "";
}

test.describe("Regresión interacción real del formulario /dashboard/reservas", () => {
  let browserBundle = "";

  test.beforeAll(async () => {
    browserBundle = await buildReservationsManagerBrowserBundle();
  });
  test("muestra alerta accesible, resalta campos y conserva todos los datos ante fechas invertidas (2026-12-24 -> 2026-12-22)", async ({
    page,
  }) => {
    await page.setContent(`
      <!DOCTYPE html>
      <html lang="es">
        <head><meta charset="utf-8" /></head>
        <body><div id="root"></div></body>
      </html>
    `);
    await page.addScriptTag({ content: browserBundle });

    // Abrir formulario + Nueva reserva
    await page.getByRole("button", { name: "+ Nueva reserva" }).click();

    await page.getByLabel("Nombre del huésped *").fill("Cliente Prueba");
    await page.getByLabel("Teléfono / WhatsApp *").fill("3001234567");
    await page.getByLabel("Fecha de entrada *").fill("2026-12-24");
    await page.getByLabel("Fecha de salida *").fill("2026-12-22");
    await page.getByLabel("Adultos *").fill("2");
    await page.getByLabel("Niños").fill("0");

    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    // 1. Aparece notificación visible y accesible (role="alert")
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(
      "La fecha de salida debe ser posterior a la fecha de entrada."
    );

    // 2. Los campos conservan sus valores
    await expect(page.getByLabel("Nombre del huésped *")).toHaveValue(
      "Cliente Prueba"
    );
    await expect(page.getByLabel("Teléfono / WhatsApp *")).toHaveValue(
      "3001234567"
    );
    await expect(page.getByLabel("Fecha de entrada *")).toHaveValue(
      "2026-12-24"
    );
    await expect(page.getByLabel("Fecha de salida *")).toHaveValue(
      "2026-12-22"
    );
    await expect(page.getByLabel("Adultos *")).toHaveValue("2");
    await expect(page.getByLabel("Niños")).toHaveValue("0");

    // 3. Campos incorrectos resaltados con aria-invalid="true"
    await expect(page.getByLabel("Fecha de entrada *")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await expect(page.getByLabel("Fecha de salida *")).toHaveAttribute(
      "aria-invalid",
      "true"
    );

    // 4. No se ejecutó la Server Action
    const callsAfterInvalid = await page.evaluate(
      () => (window as unknown as { __actionCalls: { create: number } }).__actionCalls.create
    );
    expect(callsAfterInvalid).toBe(0);

    // 5. Corregir fecha de salida y simular error del servidor: debe conservar campos
    await page.getByLabel("Fecha de salida *").fill("2026-12-26");
    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    await expect(page.getByRole("alert").first()).toContainText(
      "Error simulado del servidor"
    );
    await expect(page.getByLabel("Nombre del huésped *")).toHaveValue(
      "Cliente Prueba"
    );
    await expect(page.getByLabel("Teléfono / WhatsApp *")).toHaveValue(
      "3001234567"
    );
    const callsAfterServerError = await page.evaluate(
      () => (window as unknown as { __actionCalls: { create: number } }).__actionCalls.create
    );
    expect(callsAfterServerError).toBe(1);

    // 6. Simular guardado exitoso del servidor: cierra y muestra confirmación
    await page.evaluate(() => {
      (
        window as unknown as { __nextServerResult: { success: string } }
      ).__nextServerResult = {
        success: "Reserva registrada en estado pendiente correctamente.",
      };
    });
    await page.getByRole("button", { name: "Guardar como pendiente" }).click();

    await expect(page.getByRole("status")).toContainText(
      "Reserva registrada en estado pendiente correctamente."
    );
  });
});
