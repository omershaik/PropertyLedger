import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { signedCertificateToResponse } from "../../lib/api-mapping.js";
import {
  errorResponseSchema,
  signedCertificateResponseSchema,
} from "../../lib/schemas.js";
import type { ApiStore } from "../../lib/store.js";

export interface CertificatesRoutesOptions {
  store: ApiStore;
}

export function makeCertificatesRoutes(
  opts: CertificatesRoutesOptions,
): FastifyPluginAsyncZod {
  return async (app) => {
    /**
     * GET /v1/certificates/:certificateId
     *
     * Public lookup. The id format is `PLG-<state>-<year>-<6-digit-seq>` —
     * passed through unparsed (validated only as non-empty). The verification
     * page hits this endpoint to render the cert + on-chain proof link.
     */
    app.get(
      "/certificates/:certificateId",
      {
        schema: {
          params: z
            .object({ certificateId: z.string().min(1) })
            .strict(),
          response: {
            200: signedCertificateResponseSchema,
            404: errorResponseSchema,
          },
          tags: ["certificates"],
          summary: "Fetch a published certificate by id.",
        },
      },
      async (req, reply) => {
        const cert = opts.store.getCertificate(req.params.certificateId);
        if (cert === undefined) {
          return reply.code(404).send({
            error: {
              code: "not-found",
              message: `certificate "${req.params.certificateId}" not found`,
            },
          });
        }
        await reply.code(200).send(signedCertificateToResponse(cert));
      },
    );
  };
}
