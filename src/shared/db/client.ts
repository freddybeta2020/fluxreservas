import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

interface GlobalDbCache {
  sqlClient?: Sql;
  db?: Database;
}

const globalForDb = globalThis as unknown as {
  __fluxDbCache?: GlobalDbCache;
};

function getCache(): GlobalDbCache {
  if (!globalForDb.__fluxDbCache) {
    globalForDb.__fluxDbCache = {};
  }
  return globalForDb.__fluxDbCache;
}

/**
 * Inicializa y retorna de forma lazy el cliente SQL subyacente (`postgres.js`)
 * configurado con `prepare: false` para compatibilidad con Supavisor Transaction pooling.
 */
export function getSqlClient(): Sql {
  const cache = getCache();
  if (cache.sqlClient) {
    return cache.sqlClient;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL environment variable is required to initialize the PostgreSQL client."
    );
  }

  const client = postgres(databaseUrl, {
    prepare: false,
  });

  cache.sqlClient = client;

  return client;
}

/**
 * Retorna la instancia lazy de Drizzle ORM tipada con el esquema de FluxReservas.
 */
export function getDb(): Database {
  const cache = getCache();
  if (cache.db) {
    return cache.db;
  }

  const db = drizzle(getSqlClient(), { schema });
  cache.db = db;

  return db;
}
