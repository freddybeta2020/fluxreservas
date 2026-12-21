import { describe, expect, it } from "vitest";
import { AUDIT_MODULE } from "@/modules/audit";
import { AUTH_MODULE } from "@/modules/auth";
import { AVAILABILITY_MODULE } from "@/modules/availability";
import { ORGANIZATIONS_MODULE } from "@/modules/organizations";
import { PROPERTIES_MODULE } from "@/modules/properties";
import { PUBLIC_SITES_MODULE } from "@/modules/public-sites";
import { RESERVATIONS_MODULE } from "@/modules/reservations";
import { SITE_SETTINGS_MODULE } from "@/modules/site-settings";
import { SUBSCRIPTIONS_MODULE } from "@/modules/subscriptions";
import { UNITS_MODULE } from "@/modules/units";
import { SHARED_NAMESPACE } from "@/shared";

describe("Infraestructura modular base (Entrega 0.1)", () => {
  it("resuelve correctamente los 10 módulos de dominio y shared mediante alias @/", () => {
    const modules = [
      AUTH_MODULE,
      ORGANIZATIONS_MODULE,
      PROPERTIES_MODULE,
      UNITS_MODULE,
      AVAILABILITY_MODULE,
      RESERVATIONS_MODULE,
      PUBLIC_SITES_MODULE,
      SITE_SETTINGS_MODULE,
      SUBSCRIPTIONS_MODULE,
      AUDIT_MODULE,
    ];

    expect(modules).toHaveLength(10);
    expect(new Set(modules).size).toBe(10);
    expect(SHARED_NAMESPACE).toBe("shared");
  });
});
