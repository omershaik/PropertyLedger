/**
 * Placeholder home page.
 *
 * Brand discipline (per propertyledger-brand-guidelines.html):
 *   - Cream background, ink text. Gold for hairline accents only.
 *   - Cormorant Garamond for the institutional voice (project name, headline).
 *   - JetBrains Mono for system voice (eyebrow, build info).
 *   - No exclamation marks. No emojis. No "welcome to". No marketing language.
 *   - The page reads like a stamped page from a registry, not a product launch.
 */

const BUILD_PHASE = "Phase 1 · Foundation";
const VERSION = "v0.0.0";

export default function HomePage() {
  return (
    <main className="min-h-screen w-full bg-pl-cream">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-12 sm:px-10 sm:py-20">
        {/* Wordmark — gold mark + Cormorant wordmark, the lockup. */}
        <header className="flex items-center gap-4">
          <span
            aria-hidden
            className="flex h-10 w-10 items-center justify-center rounded-full bg-pl-gold text-pl-paper"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <span className="text-lg font-medium leading-none">P</span>
          </span>
          <div className="flex flex-col leading-none">
            <span
              className="text-lg font-medium tracking-tight text-pl-ink"
              style={{ fontFamily: "var(--font-display)" }}
            >
              PropertyLedger
            </span>
            <span className="mt-1 text-[10px] uppercase tracking-[0.18em] text-pl-text-muted font-mono">
              Trust Infrastructure for Real Estate
            </span>
          </div>
        </header>

        {/* Hairline rule — gold, the only ornament we allow on this page. */}
        <div className="mt-12 h-px w-full bg-pl-rule" />

        {/* Eyebrow + headline. */}
        <section className="mt-20 flex-1">
          <p className="text-[11px] uppercase tracking-[0.22em] text-pl-gold font-mono">
            Build · {BUILD_PHASE}
          </p>
          <h1
            className="mt-6 text-pl-ink"
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(48px, 7vw, 84px)",
              fontWeight: 500,
              lineHeight: 0.96,
              letterSpacing: "-0.025em",
            }}
          >
            The skeleton stands.
          </h1>
          <p className="mt-8 max-w-xl text-base text-pl-text-soft">
            This is the working surface for PropertyLedger&rsquo;s developer dashboard and
            public verification page. Today it carries the brand and nothing else &mdash; no
            audit pipeline, no Trust Scores, no certificates. Those land in the weeks ahead.
          </p>

          {/* Sample of all three type families, in their intended roles. */}
          <dl className="mt-16 grid grid-cols-1 gap-px bg-pl-border sm:grid-cols-3">
            <SpecCell label="Display" value="Cormorant Garamond" sample="Trust Score" displayFont />
            <SpecCell label="Body" value="Inter" sample="Audit, methodology, verified." />
            <SpecCell
              label="System"
              value="JetBrains Mono"
              sample="ULPIN-KA-29-01-0234567890"
              monoSample
            />
          </dl>
        </section>

        {/* Footer — JetBrains Mono, faint, like a registry stamp. */}
        <footer className="mt-24 flex items-center justify-between border-t border-pl-border-soft pt-6 text-[10px] uppercase tracking-[0.16em] text-pl-text-faint font-mono">
          <span>{VERSION}</span>
          <span>Mohammed Omer Shaik · 2026</span>
        </footer>
      </div>
    </main>
  );
}

interface SpecCellProps {
  label: string;
  value: string;
  sample: string;
  displayFont?: boolean;
  monoSample?: boolean;
}

function SpecCell({ label, value, sample, displayFont, monoSample }: SpecCellProps) {
  return (
    <div className="bg-pl-cream-soft px-5 py-6">
      <div className="text-[9px] uppercase tracking-[0.2em] text-pl-text-faint font-mono">
        {label}
      </div>
      <div className="mt-2 text-xs text-pl-text-muted font-mono">{value}</div>
      <div
        className="mt-4 text-pl-ink"
        style={{
          fontFamily: displayFont
            ? "var(--font-display)"
            : monoSample
              ? "var(--font-mono)"
              : "var(--font-sans)",
          fontSize: displayFont ? 28 : monoSample ? 12 : 15,
          fontWeight: displayFont ? 500 : 400,
          letterSpacing: displayFont ? "-0.015em" : undefined,
          lineHeight: 1.2,
        }}
      >
        {sample}
      </div>
    </div>
  );
}
