import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from "fastify-type-provider-zod";

/**
 * Centralized error handler.
 *
 * Maps every error type into our standard `errorResponseSchema` shape
 * (`{ error: { code, message, details? } }`). Without this, Fastify's default
 * error response (`{ statusCode, error, message }`) gets rejected by our
 * declared `400: errorResponseSchema` response serializer and downgrades to a
 * 500 with no useful body.
 *
 * Mappings:
 *   - Zod request validation → 400 "validation-error" with details
 *   - Response serialization failure → 500 "response-serialization-error"
 *     (programmer bug: a route returned a shape that doesn't satisfy its
 *     declared response schema)
 *   - Anything else with statusCode in [400..499] → forwarded with our shape
 *   - Everything else → 500 "internal-error"
 *
 * The original error is always logged with full detail, regardless of what
 * gets sent on the wire.
 */
export function apiErrorHandler(
  err: FastifyError,
  req: FastifyRequest,
  reply: FastifyReply,
): unknown {
  if (hasZodFastifySchemaValidationErrors(err)) {
    req.log.warn({ err, validation: err.validation }, "request validation failed");
    return reply.code(400).send({
      error: {
        code: "validation-error",
        message: "request body or params failed validation",
        details: err.validation,
      },
    });
  }

  if (isResponseSerializationError(err)) {
    // This is always a programmer bug — route returned a shape that doesn't
    // match its declared response schema. 500 because callers can't do anything
    // about it, but log loudly so we notice.
    req.log.error({ err }, "response serialization failed (route returned unexpected shape)");
    return reply.code(500).send({
      error: {
        code: "response-serialization-error",
        message: "server produced a response that did not match its declared schema",
      },
    });
  }

  // Honor explicit non-5xx statusCode set by routes/plugins.
  const status = err.statusCode ?? 500;
  if (status >= 400 && status < 500) {
    req.log.warn({ err }, "client error");
    return reply.code(status).send({
      error: {
        code: err.code ?? "client-error",
        message: err.message,
      },
    });
  }

  req.log.error({ err }, "internal server error");
  return reply.code(500).send({
    error: {
      code: "internal-error",
      message: "an unexpected error occurred",
    },
  });
}
