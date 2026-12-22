import { describe, expect, it } from "vitest";
import {
  MAX_MEDIA_SIZE_BYTES,
  detectImageMimeFromBytes,
  isValidTimezone,
  normalizeWhatsappNumber,
  validateMediaBuffer,
  validateMediaFile,
  validatePropertyInput,
} from "@/modules/properties";
import { validateUnitInput } from "@/modules/units";
import { isValidUuid } from "@/shared/db";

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

  it("valida magic bytes reales de JPEG, PNG y WebP y rechaza MIME manipulado", () => {
    const validJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]);
    const validWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const fakeHtmlAsJpeg = new TextEncoder().encode("<script>alert(1)</script>");

    expect(detectImageMimeFromBytes(validJpeg)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(validPng)).toBe("image/png");
    expect(detectImageMimeFromBytes(validWebp)).toBe("image/webp");
    expect(detectImageMimeFromBytes(fakeHtmlAsJpeg)).toBeNull();

    expect(validateMediaBuffer("image/jpeg", validJpeg).valid).toBe(true);
    expect(validateMediaBuffer("image/png", validPng).valid).toBe(true);
    expect(validateMediaBuffer("image/webp", validWebp).valid).toBe(true);

    // MIME manipulado: script HTML declarado como JPEG
    expect(validateMediaBuffer("image/jpeg", fakeHtmlAsJpeg).valid).toBe(false);
    // MIME manipulado: firma PNG declarada como JPEG
    expect(validateMediaBuffer("image/jpeg", validPng).valid).toBe(false);
    // Archivo vacío
    expect(validateMediaBuffer("image/jpeg", new Uint8Array()).valid).toBe(false);
  });

  it("valida identificadores UUID de forma segura (isValidUuid)", () => {
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("no-es-uuid")).toBe(false);
    expect(isValidUuid("")).toBe(false);
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000; DROP TABLE")).toBe(
      false
    );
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
