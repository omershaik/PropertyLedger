import Link from "next/link";

export default function CertificateNotFound() {
  return (
    <main className="min-h-screen w-full bg-pl-cream">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 text-center">
        <span
          aria-hidden
          className="flex h-12 w-12 items-center justify-center rounded-full bg-pl-gold text-pl-paper mb-8"
          style={{ fontFamily: "var(--font-display)" }}
        >
          <span className="text-xl font-medium leading-none">P</span>
        </span>
        <p className="text-[11px] uppercase tracking-[0.22em] text-pl-text-muted font-mono">
          Certificate not located
        </p>
        <h1
          className="mt-5 text-pl-ink"
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "clamp(36px, 5vw, 56px)",
            fontWeight: 500,
            lineHeight: 1,
            letterSpacing: "-0.025em",
          }}
        >
          We could not find this certificate.
        </h1>
        <p className="mt-6 max-w-md text-base text-pl-text-soft">
          The identifier may be mistyped, the certificate may have been superseded
          by a newer version, or it may not yet have been published. Verify the
          identifier with the developer who shared it.
        </p>
        <Link
          href="/"
          className="mt-10 inline-flex items-center justify-center rounded-sm border border-pl-ink bg-pl-ink px-6 py-3 text-sm font-medium text-pl-paper"
        >
          Return to home
        </Link>
      </div>
    </main>
  );
}
