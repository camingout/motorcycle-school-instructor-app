import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  organizationType: text("organization_type").notNull().default("school"),
  email: text("email"),
  phone: text("phone"),
  timezone: text("timezone").notNull().default("Europe/Kyiv"),
  ...timestamps,
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  authProvider: text("auth_provider").notNull().default("google"),
  authSubject: text("auth_subject"),
  email: text("email").notNull(),
  fullName: text("full_name"),
  avatarUrl: text("avatar_url"),
  ...timestamps,
}, (table) => [
  unique("users_auth_provider_subject_unique").on(table.authProvider, table.authSubject),
  unique("users_email_unique").on(table.email),
]);

export const organizationMembers = pgTable("organization_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  role: text("role").notNull(),
  status: text("status").notNull().default("active"),
  joinedAt: timestamp("joined_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("organization_members_org_user_unique").on(table.organizationId, table.userId),
  index("idx_members_user").on(table.userId, table.status),
]);

export const instructors = pgTable("instructors", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id),
  userId: uuid("user_id").references(() => users.id),
  displayName: text("display_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  color: text("color"),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
}, (table) => [
  unique("instructors_org_user_unique").on(table.organizationId, table.userId),
  unique("instructors_org_id_unique").on(table.organizationId, table.id),
  index("idx_instructors_org_active").on(table.organizationId, table.isActive),
]);
