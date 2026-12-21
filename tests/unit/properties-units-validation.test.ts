import { describe, expect, it } from "vitest";
import {
  MAX_MEDIA_SIZE_BYTES,
  isValidTimezone,
  normalizeWhatsappNumber,
  validateMediaFile,
  validatePropertyInput,
} from "@/modules/properties";
import { validateUnitInput } from "@/modules/units";

describe("Validaciones de Alojamientos y Medios", () => {
  it("normaliza y valida números de WhatsApp en formato E.164 sin '+'", () => {
    expect(normalizeWhatsappNumber("+57 300 123-4567")).toBe("573001234567");
    expect(normalizeWhatsappNumber("573001234567")).toBe("573001234567");
    expect(normalizeWhatsappNumber("03001234567")).toBeNull();
    expect(normalizeWhatsappNumber("12345")).toBeNull();
    expect(normalizeWhatsappNumber("+57 300 abc")).toBeNull();
  });

  it("valida zonas horarias IANA", () => {
    expect(isValidTimezone("America/Bogota")).toBe(true);
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Invalid/Timezone_XYZ")).toBe(false);
    expect(isValidTimezone("")).toBe(false);
  });

  it("valida entrada de propiedad y aplica defaults", () => {
    const valid = validatePropertyInput({
      name: "  Finca La Esperanza  ",
      city: "  Salento ",
      whatsappNumber: "+57 310 555-0199",
      timezone: "",
      description: "  ",
      address: "Vereda Boquía",
    });

    expect(valid).toEqual({
      valid: true,
      data: {
        name: "Finca La Esperanza",
        city: "Salento",
        whatsappNumber: "573105550199",
        timezone: "America/Bogota",
        description: null,
        address: "Vereda Boquía",
        allowSameDayBooking: true,
      },
    });

    expect(
      validatePropertyInput({
        name: "A",
        city: "Salento",
        whatsappNumber: "573105550199",
      }).valid
    ).toBe(false);
  });

  it("valida tipo MIME y tamaño de fotografías", () => {
    expect(
      validateMediaFile({ mimeType: "image/jpeg", sizeBytes: 1024 }).valid
    ).toBe(true);
    expect(
      validateMediaFile({
        mimeType: "image/webp",
        sizeBytes: MAX_MEDIA_SIZE_BYTES,
      }).valid
    ).toBe(true);
    expect(
      validateMediaFile({ mimeType: "image/gif", sizeBytes: 1024 }).valid
    ).toBe(false);
    expect(
      validateMediaFile({ mimeType: "image/png", sizeBytes: 0 }).valid
    ).toBe(false);
    expect(
      validateMediaFile({
        mimeType: "image/png",
        sizeBytes: MAX_MEDIA_SIZE_BYTES + 1,
      }).valid
    ).toBe(false);
  });
});

describe("Validaciones de Unidades", () => {
  it("exige basePrice > 0 cuando status es active", () => {
    expect(
      validateUnitInput({
        name: "Cabaña Roble",
        capacity: 4,
        status: "active",
        basePrice: 0,
      }).valid
    ).toBe(false);

    expect(
      validateUnitInput({
        name: "Cabaña Roble",
        capacity: 4,
        status: "active",
        basePrice: null,
      }).valid
    ).toBe(false);

    const inactiveZero = validateUnitInput({
      name: "Cabaña Roble",
      capacity: "4",
      status: "inactive",
      basePrice: 0,
    });
    expect(inactiveZero).toEqual({
      valid: true,
      data: {
        name: "Cabaña Roble",
        description: null,
        capacity: 4,
        status: "inactive",
        basePrice: "0.00",
      },
    });
  });

  it("valida rango de capacidad (1..50)", () => {
    expect(
      validateUnitInput({
        name: "Suite",
        capacity: 0,
        status: "active",
        basePrice: 150000,
      }).valid
    ).toBe(false);
    expect(
      validateUnitInput({
        name: "Suite",
        capacity: 51,
        status: "active",
        basePrice: 150000,
      }).valid
    ).toBe(false);
    expect(
      validateUnitInput({
        name: "Suite",
        capacity: 2.5,
        status: "active",
        basePrice: 150000,
      }).valid
    ).toBe(false);
  });
});
