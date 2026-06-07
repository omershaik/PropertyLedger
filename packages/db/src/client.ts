import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";

/**
 * Drizzle client factory.
 *
 * The factory pattern (rather than a top-level singleton) means importing this
 * package never opens a connection. Apps construct exactly one client at boot
 * and pass it through their composition root.
 */

export interface DbClientOptions {
  /** Postgres connection string. */
  url: string;
  /** Max pool size. Defaults to 10 — tune per app. */
  max?: number;
  /** Idle connection timeout in seconds. Defaults to 20. */
  idleTimeoutSeconds?: number;
  /** Whether to log queries to the console. Off by default. */
  debug?: boolean;
}

export type DbClient = ReturnType<typeof createDbClient>;

export function createDbClient(options: DbClientOptions) {
  const sql = postgres(options.url, {
    max: options.max ?? 10,
    idle_timeout: options.idleTimeoutSeconds ?? 20,
    prepare: true,
  });

  return drizzle(sql, {
    schema,
    logger: options.debug ?? false,
    casing: "snake_case",
  });
}

export { schema };
