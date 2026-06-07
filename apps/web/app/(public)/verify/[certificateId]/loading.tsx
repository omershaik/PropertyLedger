export default function VerifyLoading() {
  return (
    <main className="min-h-screen w-full bg-pl-cream">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 text-center">
        <p className="text-[11px] uppercase tracking-[0.22em] text-pl-text-muted font-mono">
          Retrieving certificate
        </p>
        <p
          className="mt-4 text-pl-ink"
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "32px",
            fontWeight: 500,
            letterSpacing: "-0.02em",
          }}
        >
          One moment.
        </p>
      </div>
    </main>
  );
}
