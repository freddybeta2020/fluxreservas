import { describe, expect, it } from "vitest";
import {
  RESERVED_SLUGS,
  normalizeSlug,
  validateOrganizationSlug,
} from "@/modules/organizations/slug";

describe("organizations/slug - normalizeSlug", () => {
  it("normaliza espacios, mayúsculas, acentos y caracteres inválidos a formato DNS", () => {
    expect(normalizeSlug("  Villa Celina  ")).toBe("villa-celina");
    expect(normalizeSlug("CABAÑAS DEL LAGO 1")).toBe("cabanas-del-lago-1");
    expect(normalizeSlug("Finca___El   Sol!!")).toBe("finca-el-sol");
    expect(normalizeSlug("---mi-alojamiento---")).toBe("mi-alojamiento");
    expect(normalizeSlug("Hostal San José & Spa")).toBe("hostal-san-jose-spa");
  });

  it("trunca a 63 caracteres sin dejar guiones al final", () => {
    const longInput = `${"a".repeat(62)}-bbb`;
    const normalized = normalizeSlug(longInput);

    expect(normalized.length).toBeLessThanOrEqual(63);
    expect(normalized).toBe("a".repeat(62));
    expect(normalized.endsWith("-")).toBe(false);
  });

  it("retorna cadena vacía cuando no hay caracteres alfanuméricos válidos", () => {
    expect(normalizeSlug("   --- !!! @@@   ")).toBe("");
  });
});

describe("organizations/slug - validateOrganizationSlug", () => {
  it("acepta slugs válidos como 'villa-celina' y 'finca-el-sol-1'", () => {
    expect(validateOrganizationSlug("villa-celina")).toEqual({
      valid: true,
      slug: "villa-celina",
    });
    expect(validateOrganizationSlug("finca-el-sol-1")).toEqual({
      valid: true,
      slug: "finca-el-sol-1",
    });
    expect(validateOrganizationSlug("  Villa-Celina  ")).toEqual({
      valid: true,
      slug: "villa-celina",
    });
    expect(validateOrganizationSlug("a".repeat(63))).toEqual({
      valid: true,
      slug: "a".repeat(63),
    });
  });

  it("rechaza todos los slugs reservados", () => {
    const expectedReserved = [
      "www",
      "app",
      "api",
      "admin",
      "auth",
      "mail",
      "static",
    ];
    expect([...RESERVED_SLUGS]).toEqual(expectedReserved);

    for (const reserved of expectedReserved) {
      const result = validateOrganizationSlug(reserved);
      expect(result.valid).toBe(false);
      if (!result.valid) {
        expect(result.error).toMatch(/reservado/i);
      }
    }
  });

  it("rechaza slugs vacíos o demasiado cortos ('ab')", () => {
    expect(validateOrganizationSlug("").valid).toBe(false);
    expect(validateOrganizationSlug("   ").valid).toBe(false);

    const shortResult = validateOrganizationSlug("ab");
    expect(shortResult.valid).toBe(false);
  });

  it("rechaza slugs demasiado largos (> 63 caracteres)", () => {
    const tooLong = "a".repeat(64);
    const result = validateOrganizationSlug(tooLong);

    expect(result.valid).toBe(false);
  });

  it("rechaza slugs con guiones al inicio o al final ('-abc', 'abc-')", () => {
    expect(validateOrganizationSlug("-abc").valid).toBe(false);
    expect(validateOrganizationSlug("abc-").valid).toBe(false);
    expect(validateOrganizationSlug("-abc-").valid).toBe(false);
  });

  it("rechaza slugs con caracteres inválidos", () => {
    const invalidSlugs = [
      "villa celina",
      "villa_celina",
      "villa.celina",
      "cabañas",
      "hotel@1",
      "mi/sitio",
    ];

    for (const invalid of invalidSlugs) {
      expect(validateOrganizationSlug(invalid).valid).toBe(false);
    }
  });
});
