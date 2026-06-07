import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryChecks } from "@/components/verify/category-checks";
import { TrustScoreSeal } from "@/components/verify/trust-score-seal";
import { VerificationProof } from "@/components/verify/verification-proof";
import { fetchCertificate } from "@/lib/api-client";
import { formatScore, formatVerificationDate, gradeLabel } from "@/lib/format";

/**
 * Public verification page — `/verify/:certificateId`.
 *
 * The most important UI surface in PropertyLedger. Per CLAUDE.md:
 *   - Loads fast (<1.5s on 3G).
 *   - Trust Score and Grade are the only loud elements.
 *   - "Tamper-proof verification" line, subtle.
 *   - Mobile-first.
 *   - Open Graph + Twitter Card meta with the score.
 *   - Never says "blockchain", "crypto", "Web3", "NFT", "token", "wallet".
 *   - Uses "verifiable", "tamper-proof", "permanent record", "publicly auditable".
 *
 * Brand: Cormorant Garamond for institutional voice (project name, score
 * numeral), Inter for body, JetBrains Mono for system identifiers (ULPIN,
 * methodology version, hashes). PL Cream background, Ink text, Gold for
 * authority accents, Emerald for the verification seal.
 */

interface PageProps {
  params: Promise<{ certificateId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { certificateId } = await params;
  const cert = await safeFetch(certificateId);
  if (cert === null) {
    return {
      title: "Certificate not found",
      robots: { index: false, follow: false },
    };
  }
  const { content } = cert;
  const title = `${content.projectName} · Trust Score ${formatScore(content.trustScore)} · Grade ${content.grade}`;
  const description = `${content.projectName} by ${content.developerName}. PropertyLedger Trust Score ${formatScore(content.trustScore)} of 1,000. ${gradeLabel(content.grade)}. Independently verifiable.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      siteName: "PropertyLedger",
      locale: "en_IN",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    // The page is public, but we don't want crawler noise during MVP — flip
    // this when production launches.
    robots: { index: false, follow: false },
  };
}

export default async function VerifyPage({ params }: PageProps) {
  const { certificateId } = await params;
  const cert = await fetchCertificate(certificateId);
  if (cert === null) notFound();

  const { content, envelope } = cert;

  return (
    <main className="min-h-screen w-full bg-pl-cream">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-10 sm:px-10 sm:py-16">
        {/* ── Wordmark ─────────────────────────────────────────────────── */}
        <header className="flex items-center gap-3">
          <span
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-full bg-pl-gold text-pl-paper"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <span className="text-base font-medium leading-none">P</span>
          </span>
          <div className="flex flex-col leading-none">
            <span
              className="text-sm font-medium tracking-tight text-pl-ink"
              style={{ fontFamily: "var(--font-display)" }}
            >
              PropertyLedger
            </span>
            <span className="mt-1 text-[9px] uppercase tracking-[0.2em] text-pl-text-muted font-mono">
              Trust Certificate
            </span>
          </div>
        </header>

        {/* ── Hairline rule ────────────────────────────────────────────── */}
        <div className="mt-10 h-px w-full bg-pl-rule" />

        {/* ── Project name + developer ─────────────────────────────────── */}
        <section className="mt-12">
          <p className="text-[11px] uppercase tracking-[0.22em] text-pl-text-muted font-mono">
            This is to certify that
          </p>
          <h1
            className="mt-4 text-pl-ink"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(40px, 6vw, 64px)",
              fontWeight: 500,
              lineHeight: 1.0,
              letterSpacing: "-0.025em",
            }}
          >
            {content.projectName}
          </h1>
          <p className="mt-3 text-base text-pl-text-soft">
            developed by{" "}
            <span className="text-pl-ink font-medium">{content.developerName}</span>
          </p>
          <p className="mt-1 text-xs text-pl-text-faint font-mono">
            ULPIN&nbsp;<span className="text-pl-text-muted">{content.ulpin}</span>
          </p>
        </section>

        {/* ── Trust Score ─────────────────────────────────────────────── */}
        <section className="mt-16 flex flex-col items-center text-center">
          <TrustScoreSeal score={content.trustScore} grade={content.grade} />
        </section>

        {/* ── Category checks ─────────────────────────────────────────── */}
        <section className="mt-14">
          <p className="text-[10px] uppercase tracking-[0.22em] text-pl-gold font-mono">
            Audit categories
          </p>
          <div className="mt-5">
            <CategoryChecks />
          </div>
        </section>

        {/* ── Issued / Methodology ────────────────────────────────────── */}
        <section className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Meta label="Issued" value={formatVerificationDate(content.issuedAt)} />
          <Meta label="Valid until" value={formatVerificationDate(content.validUntil)} />
          <Meta label="Methodology" value={content.methodologyVersion} mono />
        </section>

        {/* ── Tamper-proof verification ───────────────────────────────── */}
        <div className="mt-14">
          <VerificationProof
            contentHash={envelope.contentHash}
            signedAt={formatVerificationDate(envelope.signedAt)}
          />
        </div>

        {/* ── Actions ─────────────────────────────────────────────────── */}
        <section className="mt-10 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center rounded-sm border border-pl-ink bg-pl-ink px-6 py-3 text-sm font-medium text-pl-paper opacity-60"
            title="Coming soon"
          >
            Download full report (PDF)
          </button>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center rounded-sm border border-pl-ink bg-transparent px-6 py-3 text-sm font-medium text-pl-ink opacity-60"
            title="Coming soon"
          >
            Share with bank or lawyer
          </button>
        </section>

        {/* ── Footer ──────────────────────────────────────────────────── */}
        <footer className="mt-20 flex items-center justify-between border-t border-pl-border-soft pt-6 text-[10px] uppercase tracking-[0.16em] text-pl-text-faint font-mono">
          <span>{content.certificateId}</span>
          <span>PropertyLedger</span>
        </footer>
      </div>
    </main>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="bg-pl-cream-soft px-4 py-3 border border-pl-border-soft">
      <div className="text-[9px] uppercase tracking-[0.2em] text-pl-text-faint font-mono">
        {label}
      </div>
      <div
        className="mt-1 text-sm text-pl-ink"
        style={mono ? { fontFamily: "var(--font-mono)" } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

// generateMetadata fetches separately; cache the call so the page render
// doesn't double-fetch.
const metadataFetchCache = new Map<string, Awaited<ReturnType<typeof fetchCertificate>>>();
async function safeFetch(certificateId: string) {
  if (metadataFetchCache.has(certificateId)) {
    return metadataFetchCache.get(certificateId) ?? null;
  }
  try {
    const res = await fetchCertificate(certificateId);
    metadataFetchCache.set(certificateId, res);
    return res;
  } catch {
    return null;
  }
}
