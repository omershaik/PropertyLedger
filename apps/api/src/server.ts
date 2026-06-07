import sensible from "@fastify/sensible";
import type {
  CertificateIssuer,
  CheckRunnerRegistry,
  Methodology,
} from "@propertyledger/core";
import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { AppEnv } from "./lib/env.js";
import { apiErrorHandler } from "./lib/error-handler.js";
import { createDevIssuer } from "./lib/issuer.js";
import { createDevRunners } from "./lib/runners.js";
import { InMemoryApiStore, type ApiStore } from "./lib/store.js";
import { makeV1Routes } from "./routes/v1/index.js";

/**
 * Server factory.
 *
 * Two arguments:
 *   - `env` — validated environment (port, log level, etc.)
 *   - `deps` — dependency injection slots; each defaults to a dev impl
 *
 * Tests pass fixed `deps` for deterministic golden assertions; production
 * uses the defaults plus its own swap of `issuer` to a hardware-wallet impl.
 */
export interface ServerDeps {
  store?: ApiStore;
  issuer?: CertificateIssuer;
  runners?: CheckRunnerRegistry;
  methodology?: Methodology;
  /** Inject a deterministic clock for tests. */
  clock?: () => Date;
  /** Inject a deterministic id generator for tests. */
  generateId?: () => string;
}

export async function buildServer(env: AppEnv, deps: ServerDeps = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          'req.headers["x-api-key"]',
          "*.password",
          "*.secret",
          "*.token",
          "*.privateKey",
        ],
        censor: "[REDACTED]",
      },
      transport:
        env.NODE_ENV === "development"
          ? {
              target: "pino-pretty",
              options: { colorize: true, translateTime: "SYS:HH:MM:ss.l", singleLine: false },
            }
          : undefined,
    },
    disableRequestLogging: false,
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(apiErrorHandler);

  await app.register(sensible);

  const store = deps.store ?? new InMemoryApiStore();
  const issuer = deps.issuer ?? createDevIssuer();
  const runners = deps.runners ?? createDevRunners();

  if (env.NODE_ENV !== "test") {
    app.log.info(
      {
        issuerKeyId: issuer.keyId,
        issuerPublicKey: bytesToHex(issuer.publicKey),
        runnerCount: runners.size,
      },
      "API booted",
    );
  }

  await app.register(
    makeV1Routes({
      store,
      issuer,
      runners,
      ...(deps.methodology !== undefined ? { methodology: deps.methodology } : {}),
      ...(deps.clock !== undefined ? { clock: deps.clock } : {}),
      ...(deps.generateId !== undefined ? { generateId: deps.generateId } : {}),
    }),
    { prefix: "/v1" },
  );

  return app;
}

function bytesToHex(b: Uint8Array): string {
  let s = "0x";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
