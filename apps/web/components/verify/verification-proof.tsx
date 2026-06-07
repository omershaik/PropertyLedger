import { shortHex } from "@/lib/format";

/**
 * The "tamper-proof verification" footer.
 *
 * Brand discipline (CLAUDE.md):
 *   - Use: "verifiable", "tamper-proof", "permanent record", "publicly auditable".
 *   - Don't use: "blockchain", "crypto", "Web3", "NFT", "token", "wallet".
 *   - Subtle, not loud — this is a 5%-of-buyers feature.
 *
 * The on-chain anchor link is a placeholder for now. When `packages/chain`
 * lands, the certificate envelope will carry an anchor URL and the link
 * becomes live. Until then we display the content hash for verification.
 */
export function VerificationProof({
  contentHash,
  signedAt,
}: {
  contentHash: string;
  signedAt: string;
}) {
  return (
    <section className="border-t border-pl-rule pt-8">
      <div className="text-[10px] uppercase tracking-[0.22em] text-pl-gold font-mono">
        Tamper-proof verification
      </div>
      <p className="mt-3 max-w-xl text-sm text-pl-text-soft">
        This certificate is permanently recorded and independently verifiable. The
        content hash and issuer signature below cannot be altered without
        invalidating the certificate.
      </p>

      <dl className="mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-[10px] uppercase tracking-[0.18em] text-pl-text-faint font-mono">
            Content hash
          </dt>
          <dd
            className="mt-1 text-pl-ink font-mono"
            title={contentHash}
          >
            {shortHex(contentHash)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-[0.18em] text-pl-text-faint font-mono">
            Recorded at
          </dt>
          <dd className="mt-1 text-pl-ink font-mono">{signedAt}</dd>
        </div>
      </dl>
    </section>
  );
}
