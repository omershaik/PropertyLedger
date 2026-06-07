import { relations } from "drizzle-orm";
import { index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { properties } from "./properties.js";
import { stateCodeEnum } from "./enums.js";

/**
 * `projects` — a developer's project (one or more properties grouped together).
 *
 * The `developer_id` foreign key points at `developers`, which is part of the
 * auth-adjacent schema and gets defined when we wire up Supabase/Clerk. Until
 * then the column holds the developer's UUID without a referential constraint.
 */
export const projects = pgTable(
  "projects",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Developer who owns this project. FK target lands in a follow-up batch. */
    developerId: uuid("developer_id").notNull(),
    name: text().notNull(),
    stateCode: stateCodeEnum("state_code").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("projects_developer_idx").on(t.developerId)],
);

/**
 * `project_properties` — many-to-many junction. A project can span many
 * properties; a property can theoretically be claimed by more than one project
 * over its lifetime (rare, but possible after subdivisions or transfers).
 */
export const projectProperties = pgTable(
  "project_properties",
  {
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "restrict" }),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.propertyId] })],
);

export const projectsRelations = relations(projects, ({ many }) => ({
  properties: many(projectProperties),
}));

export const projectPropertiesRelations = relations(projectProperties, ({ one }) => ({
  project: one(projects, {
    fields: [projectProperties.projectId],
    references: [projects.id],
  }),
  property: one(properties, {
    fields: [projectProperties.propertyId],
    references: [properties.id],
  }),
}));
