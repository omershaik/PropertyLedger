import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit config — drives `db:generate`, `db:migrate`, `db:studio`.
 *
 * Migration discipline (CLAUDE.md):
 *   - Never edit a published migration.
 *   - Never run destructive migrations in production without a verified
 *     <24h backup.
 */
export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations are run against a real database; the env var is required at
    // CLI invocation time but not at module-load time.
    url: process.env["DATABASE_URL"] ?? "",
  },
  strict: true,
  verbose: true,
  casing: "snake_case",
});
