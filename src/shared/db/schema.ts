import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authProviderId: varchar("auth_provider_id", { length: 255 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    platformRole: varchar("platform_role", { length: 30 }).notNull().default("user"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("uq_users_auth_provider_id").on(table.authProviderId),
    uniqueIndex("uq_users_email_active")
      .on(table.email)
      .where(sql`${table.deletedAt} IS NULL`),
    check("chk_users_platform_role", sql`${table.platformRole} IN ('user', 'platform_admin')`),
  ]
);

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 63 }).notNull(),
    status: varchar("status", { length: 30 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("uq_organizations_slug").on(table.slug),
    index("idx_organizations_status").on(table.status),
    check(
      "chk_organizations_slug_dns",
      sql`${table.slug} ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$'`
    ),
    check(
      "chk_organizations_slug_reserved",
      sql`${table.slug} NOT IN ('www', 'app', 'api', 'admin', 'auth', 'mail', 'static')`
    ),
    check(
      "chk_organizations_status",
      sql`${table.status} IN ('active', 'suspended', 'archived')`
    ),
  ]
);

export const organizationMembers = pgTable(
  "organization_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    role: varchar("role", { length: 30 }).notNull().default("owner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_organization_members_org_user").on(table.organizationId, table.userId),
    index("idx_organization_members_user_id").on(table.userId),
    check("chk_organization_members_role", sql`${table.role} IN ('owner', 'collaborator')`),
  ]
);

export const properties = pgTable(
  "properties",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    address: text("address"),
    city: varchar("city", { length: 100 }).notNull(),
    whatsappNumber: varchar("whatsapp_number", { length: 20 }).notNull(),
    timezone: varchar("timezone", { length: 64 }).notNull().default("America/Bogota"),
    allowSameDayBooking: boolean("allow_same_day_booking").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("uq_properties_org_id").on(table.organizationId, table.id),
    uniqueIndex("uq_properties_org_active")
      .on(table.organizationId)
      .where(sql`${table.deletedAt} IS NULL`),
    check(
      "chk_properties_whatsapp_e164",
      sql`${table.whatsappNumber} ~ '^[1-9][0-9]{7,14}$'`
    ),
  ]
);

export const units = pgTable(
  "units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    capacity: integer("capacity").notNull(),
    basePrice: numeric("base_price", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 3 }).notNull().default("COP"),
    status: varchar("status", { length: 30 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("uq_units_org_id").on(table.organizationId, table.id),
    foreignKey({
      name: "fk_units_property_tenant",
      columns: [table.organizationId, table.propertyId],
      foreignColumns: [properties.organizationId, properties.id],
    }).onDelete("restrict"),
    index("idx_units_org_property_active")
      .on(table.organizationId, table.propertyId)
      .where(sql`${table.deletedAt} IS NULL`),
    check("chk_units_capacity", sql`${table.capacity} > 0`),
    check(
      "chk_units_base_price",
      sql`${table.basePrice} IS NULL OR ${table.basePrice} >= 0`
    ),
    check("chk_units_status", sql`${table.status} IN ('active', 'inactive', 'maintenance')`),
    check("chk_units_currency", sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ]
);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    unitId: uuid("unit_id").notNull(),
    guestName: varchar("guest_name", { length: 150 }).notNull(),
    guestEmail: varchar("guest_email", { length: 255 }),
    guestPhone: varchar("guest_phone", { length: 30 }).notNull(),
    adults: integer("adults").notNull(),
    children: integer("children").notNull().default(0),
    checkIn: date("check_in", { mode: "string" }).notNull(),
    checkOut: date("check_out", { mode: "string" }).notNull(),
    estimatedPrice: numeric("estimated_price", { precision: 12, scale: 2 }).notNull(),
    agreedPrice: numeric("agreed_price", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 3 }).notNull().default("COP"),
    status: varchar("status", { length: 30 }).notNull().default("pending"),
    notes: text("notes"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_reservations_org_id").on(table.organizationId, table.id),
    foreignKey({
      name: "fk_reservations_unit_tenant",
      columns: [table.organizationId, table.unitId],
      foreignColumns: [units.organizationId, units.id],
    }).onDelete("restrict"),
    index("idx_reservations_org_unit_status").on(
      table.organizationId,
      table.unitId,
      table.status
    ),
    index("idx_reservations_org_dates").on(
      table.organizationId,
      table.checkIn,
      table.checkOut
    ),
    check("chk_reservations_adults", sql`${table.adults} >= 1`),
    check("chk_reservations_children", sql`${table.children} >= 0`),
    check("chk_reservations_dates", sql`${table.checkOut} > ${table.checkIn}`),
    check("chk_reservations_estimated_price", sql`${table.estimatedPrice} >= 0`),
    check(
      "chk_reservations_agreed_price",
      sql`${table.agreedPrice} IS NULL OR ${table.agreedPrice} >= 0`
    ),
    check(
      "chk_reservations_status",
      sql`${table.status} IN ('pending', 'confirmed', 'cancelled')`
    ),
    check("chk_reservations_currency", sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ]
);

export const unitOccupancy = pgTable(
  "unit_occupancy",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    unitId: uuid("unit_id").notNull(),
    reservationId: uuid("reservation_id"),
    occupancyType: varchar("occupancy_type", { length: 30 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    reason: text("reason"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "fk_unit_occupancy_unit_tenant",
      columns: [table.organizationId, table.unitId],
      foreignColumns: [units.organizationId, units.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_unit_occupancy_reservation_tenant",
      columns: [table.organizationId, table.reservationId],
      foreignColumns: [reservations.organizationId, reservations.id],
    }).onDelete("restrict"),
    uniqueIndex("uq_unit_occupancy_active_reservation")
      .on(table.reservationId)
      .where(sql`${table.status} = 'active' AND ${table.reservationId} IS NOT NULL`),
    index("idx_unit_occupancy_org_unit_status").on(
      table.organizationId,
      table.unitId,
      table.status
    ),
    check("chk_unit_occupancy_dates", sql`${table.endDate} > ${table.startDate}`),
    check(
      "chk_unit_occupancy_type",
      sql`${table.occupancyType} IN ('reservation', 'manual_block')`
    ),
    check("chk_unit_occupancy_status", sql`${table.status} IN ('active', 'released')`),
    check(
      "chk_unit_occupancy_reservation_coherence",
      sql`(${table.occupancyType} = 'reservation' AND ${table.reservationId} IS NOT NULL) OR (${table.occupancyType} = 'manual_block' AND ${table.reservationId} IS NULL)`
    ),
  ]
);

export const media = pgTable(
  "media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    propertyId: uuid("property_id").notNull(),
    unitId: uuid("unit_id"),
    storagePath: text("storage_path").notNull(),
    altText: varchar("alt_text", { length: 255 }),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    visibility: varchar("visibility", { length: 20 }).notNull().default("public"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "fk_media_property_tenant",
      columns: [table.organizationId, table.propertyId],
      foreignColumns: [properties.organizationId, properties.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "fk_media_unit_tenant",
      columns: [table.organizationId, table.unitId],
      foreignColumns: [units.organizationId, units.id],
    }).onDelete("restrict"),
    index("idx_media_org_prop_unit_sort")
      .on(table.organizationId, table.propertyId, table.unitId, table.sortOrder)
      .where(sql`${table.deletedAt} IS NULL`),
    check("chk_media_size_bytes", sql`${table.sizeBytes} > 0`),
    check("chk_media_sort_order", sql`${table.sortOrder} >= 0`),
    check("chk_media_visibility", sql`${table.visibility} IN ('public', 'private')`),
    check(
      "chk_media_mime_type",
      sql`${table.mimeType} IN ('image/jpeg', 'image/png', 'image/webp')`
    ),
  ]
);

export const siteSettings = pgTable(
  "site_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    templateId: varchar("template_id", { length: 100 }).notNull().default("default"),
    primaryColor: varchar("primary_color", { length: 20 }).notNull().default("#0F172A"),
    secondaryColor: varchar("secondary_color", { length: 20 }).notNull().default("#38BDF8"),
    logoPath: text("logo_path"),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_site_settings_organization_id").on(table.organizationId),
    check(
      "chk_site_settings_primary_color",
      sql`${table.primaryColor} ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$'`
    ),
    check(
      "chk_site_settings_secondary_color",
      sql`${table.secondaryColor} ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$'`
    ),
  ]
);

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 50 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    monthlyPrice: numeric("monthly_price", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("COP"),
    maxUnits: integer("max_units").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_plans_code").on(table.code),
    check("chk_plans_monthly_price", sql`${table.monthlyPrice} >= 0`),
    check("chk_plans_max_units", sql`${table.maxUnits} > 0`),
    check("chk_plans_currency", sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ]
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 30 }).notNull().default("active"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uq_subscriptions_org_active")
      .on(table.organizationId)
      .where(sql`${table.status} = 'active'`),
    index("idx_subscriptions_org_status").on(table.organizationId, table.status),
    check(
      "chk_subscriptions_status",
      sql`${table.status} IN ('active', 'trial', 'past_due', 'suspended', 'cancelled')`
    ),
    check(
      "chk_subscriptions_dates",
      sql`${table.endDate} IS NULL OR ${table.endDate} >= ${table.startDate}`
    ),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "restrict",
    }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 50 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_audit_logs_org_created_at").on(table.organizationId, table.createdAt),
  ]
);
