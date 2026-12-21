import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, getSqlClient } from "@/shared/db/client";
import { assertValidUuid, withTenantContext } from "@/shared/db/context";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/0001_init.sql"
);

function resetDbCache(): void {
  const globalForDb = globalThis as unknown as {
    __fluxDbCache?: { sqlClient?: unknown; db?: unknown };
  };
  delete globalForDb.__fluxDbCache;
}

describe("db/context - assertValidUuid & withTenantContext", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    resetDbCache();
  });

  afterEach(() => {
    resetDbCache();
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it("acepta UUIDs válidos en minúsculas, mayúsculas y con espacios alrededor", () => {
    const lower = "550e8400-e29b-41d4-a716-446655440000";
    const upper = "550E8400-E29B-41D4-A716-446655440000";

    expect(assertValidUuid(lower)).toBe(lower);
    expect(assertValidUuid(upper)).toBe(upper);
    expect(assertValidUuid(`  ${lower}  `)).toBe(lower);
  });

  it("rechaza cadenas vacías, strings arbitrarios, formatos inválidos e intentos de inyección", () => {
    const invalidInputs = [
      "",
      "   ",
      "not-a-uuid",
      "550e8400-e29b-41d4-a716-44665544000", // corto
      "550e8400-e29b-41d4-a716-4466554400000", // largo
      "550e8400-e29b-41d4-a716-44665544000g", // carácter no hex
      "' OR '1'='1",
      "550e8400-e29b-41d4-a716-446655440000'; DROP TABLE users; --",
    ];

    for (const input of invalidInputs) {
      expect(() => assertValidUuid(input)).toThrow(
        "Invalid UUID provided for organizationId."
      );
    }

    expect(() =>
      assertValidUuid(null as unknown as string, "tenantId")
    ).toThrow("Invalid UUID provided for tenantId.");
    expect(() =>
      assertValidUuid(undefined as unknown as string, "tenantId")
    ).toThrow("Invalid UUID provided for tenantId.");
  });

  it("withTenantContext rechaza UUID inválido antes de abrir conexión o transacción (fail-closed)", async () => {
    delete process.env.DATABASE_URL;

    await expect(
      withTenantContext("invalid-org-id", async () => "should-not-run")
    ).rejects.toThrow("Invalid UUID provided for organizationId.");
  });

  it("getSqlClient y getDb lanzan error explícito si DATABASE_URL no está configurada", () => {
    delete process.env.DATABASE_URL;

    expect(() => getSqlClient()).toThrow(
      "DATABASE_URL environment variable is required to initialize the PostgreSQL client."
    );
    expect(() => getDb()).toThrow(
      "DATABASE_URL environment variable is required to initialize the PostgreSQL client."
    );

    process.env.DATABASE_URL = "   ";
    expect(() => getSqlClient()).toThrow(
      "DATABASE_URL environment variable is required to initialize the PostgreSQL client."
    );
  });
});

describe("supabase/migrations/0001_init.sql - verificación estructural", () => {
  const migrationSql = fs.readFileSync(MIGRATION_PATH, "utf8");

  it("declara las extensiones pgcrypto y btree_gist", () => {
    expect(migrationSql).toMatch(/CREATE EXTENSION IF NOT EXISTS "pgcrypto"/);
    expect(migrationSql).toMatch(/CREATE EXTENSION IF NOT EXISTS "btree_gist"/);
  });

  it("contiene las 12 tablas del modelo v0.2", () => {
    const expectedTables = [
      "users",
      "organizations",
      "organization_members",
      "properties",
      "units",
      "reservations",
      "unit_occupancy",
      "media",
      "site_settings",
      "plans",
      "subscriptions",
      "audit_logs",
    ];

    for (const table of expectedTables) {
      expect(migrationSql).toMatch(
        new RegExp(`CREATE TABLE ${table}\\s*\\(`)
      );
    }
  });

  it("configura EXCLUDE USING GiST con daterange semiabierto [) y filtro active en unit_occupancy", () => {
    expect(migrationSql).toMatch(/EXCLUDE USING GiST\s*\(/);
    expect(migrationSql).toMatch(/unit_id WITH =/);
    expect(migrationSql).toMatch(/daterange\(start_date,\s*end_date,\s*'\[\)'\)\s*WITH\s*&&/);
    expect(migrationSql).toMatch(/WHERE\s*\(status\s*=\s*'active'\)/);
  });

  it("habilita ENABLE y FORCE ROW LEVEL SECURITY en las 9 tablas multi-tenant", () => {
    const rlsTables = [
      "organization_members",
      "properties",
      "units",
      "reservations",
      "unit_occupancy",
      "media",
      "site_settings",
      "subscriptions",
      "audit_logs",
    ];

    for (const table of rlsTables) {
      expect(migrationSql).toMatch(
        new RegExp(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`)
      );
      expect(migrationSql).toMatch(
        new RegExp(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY;`)
      );
    }
  });

  it("define el rol flux_app sin BYPASSRLS ni SUPERUSER y protege get_public_site_by_slug", () => {
    expect(migrationSql).toMatch(
      /CREATE ROLE flux_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;/
    );
    expect(migrationSql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.get_public_site_by_slug\(p_slug TEXT\)/
    );
    expect(migrationSql).toMatch(/SECURITY DEFINER/);
    expect(migrationSql).toMatch(/SET search_path = public, pg_temp/);
    expect(migrationSql).toMatch(
      /REVOKE ALL ON FUNCTION public\.get_public_site_by_slug\(TEXT\) FROM PUBLIC;/
    );
    expect(migrationSql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.get_public_site_by_slug\(TEXT\) TO flux_app;/
    );
  });

  it("incluye el seed idempotente del plan emprendedor a 60000.00 COP", () => {
    expect(migrationSql).toMatch(
      /VALUES\s*\('emprendedor',\s*'Emprendedor',\s*60000\.00,\s*'COP',\s*2,\s*TRUE\)/
    );
    expect(migrationSql).toMatch(/ON CONFLICT \(code\) DO NOTHING;/);
  });
});
