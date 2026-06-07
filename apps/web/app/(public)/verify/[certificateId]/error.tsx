"use client";

import { useEffect } from "react";

export default function VerifyError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // eslint-disable-next-line no-console
    console.error("Verification page error:", error);
  }, [error]);

  return (
    <main className="min-h-screen w-full bg-pl-cream">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-6 text-center">
        <p className="text-[11px] uppercase tracking-[0.22em] text-pl-text-muted font-mono">
          Temporary issue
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
          We could not load this certificate right now.
        </h1>
        <p className="mt-6 max-w-md text-base text-pl-text-soft">
          Refresh the page to try again. If the issue persists, contact the
          developer who shared this certificate.
        </p>
      </div>
    </main>
  );
}
