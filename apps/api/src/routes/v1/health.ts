import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

/**
 * Liveness endpoint. Does NOT check downstream dependencies — when we add a
 * true readiness probe it lives at `/v1/health/ready` and may legitimately
 * return non-200 if a dependency is degraded.
 */
const healthResponseSchema = z
  .object({
    status: z.literal("ok"),
    uptimeSeconds: z.number().nonnegative(),
    version: z.string(),
    commit: z.string(),
    startedAt: z.string().datetime(),
  })
  .strict();

const startedAt = new Date();

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/health",
    {
      schema: {
        response: { 200: healthResponseSchema },
        tags: ["meta"],
        summary: "Liveness probe.",
      },
    },
    async () => ({
      status: "ok" as const,
      uptimeSeconds: process.uptime(),
      version: process.env["npm_package_version"] ?? "0.0.0",
      commit: process.env["GIT_COMMIT"] ?? "unknown",
      startedAt: startedAt.toISOString(),
    }),
  );
};
