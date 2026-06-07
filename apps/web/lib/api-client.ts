import "server-only";
import {
  signedCertificateResponseSchema,
  type SignedCertificateResponse,
} from "@propertyledger/api-schemas";

/**
 * Server-only API client for the public verification surface.
 *
 * Why server-only: the verification page is a Server Component. The browser
 * never imports this module — `import "server-only"` enforces that at build
 * time. If a Client Component ever tries to pull this in, Next throws.
 *
 * Discipline:
 *   - Every response is validated through Zod against the shared schemas.
 *     A drifted API response throws here rather than silently mis-rendering.
 *   - 404s are normal (unknown certificate id) and return null.
 *   - Transport errors (network down, 5xx, schema mismatch) throw.
 */

const apiBaseUrl = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";

export class ApiClientError extends Error {
  public readonly status?: number;

  public constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiClientError";
    if (status !== undefined) this.status = status;
  }
}

export interface FetchCertificateOptions {
  /** Override the cache TTL in seconds. Default: 5 minutes. */
  revalidateSeconds?: number;
  /** Optional fetch-level signal for cancellation. */
  signal?: AbortSignal;
}

/**
 * Fetch a published certificate by id. Returns null when the API returns 404
 * (the certificate either doesn't exist or hasn't been published yet).
 */
export async function fetchCertificate(
  certificateId: string,
  options: FetchCertificateOptions = {},
): Promise<SignedCertificateResponse | null> {
  const url = `${apiBaseUrl}/v1/certificates/${encodeURIComponent(certificateId)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      next: { revalidate: options.revalidateSeconds ?? 300 },
      ...(options.signal !== undefined ? { signal: options.signal } : {}),
    });
  } catch (cause) {
    throw new ApiClientError(`Failed to reach API at ${url}: ${String(cause)}`);
  }

  if (res.status === 404) return null;
  if (!res.ok) {
    throw new ApiClientError(
      `API returned ${String(res.status)} for ${url}`,
      res.status,
    );
  }

  const json = (await res.json()) as unknown;
  const parsed = signedCertificateResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(
      `API response did not match the expected schema: ${parsed.error.message}`,
    );
  }
  return parsed.data;
}
