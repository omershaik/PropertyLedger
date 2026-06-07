import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { AuditsRoutesOptions } from "./audits.js";
import { makeAuditsRoutes } from "./audits.js";
import type { CertificatesRoutesOptions } from "./certificates.js";
import { makeCertificatesRoutes } from "./certificates.js";
import { healthRoutes } from "./health.js";

export type V1RoutesOptions = AuditsRoutesOptions & CertificatesRoutesOptions;

/** Compose every v1 route group under a single plugin. */
export function makeV1Routes(opts: V1RoutesOptions): FastifyPluginAsyncZod {
  return async (app) => {
    await app.register(healthRoutes);
    await app.register(makeAuditsRoutes(opts));
    await app.register(makeCertificatesRoutes(opts));
  };
}
