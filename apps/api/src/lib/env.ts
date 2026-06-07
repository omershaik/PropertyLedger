import { z } from "zod";

/**
 * Strongly-typed environment for the API.
 *
 * `loadEnv()` is called once at boot. Anywhere else that needs an env value
 * should receive it as an injected dependency rather than reading
 * `process.env` directly — that way tests can substitute clean values.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  /** Optional in local dev so the API boots without a DB. Required in production. */
  DATABASE_URL: z.string().url().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Print every issue, then bail. Don't continue with a half-loaded env.
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${issues.join("\n")}`);
  }
  if (parsed.data.NODE_ENV === "production" && !parsed.data.DATABASE_URL) {
    throw new Error("DATABASE_URL is required in production.");
  }
  return parsed.data;
}
