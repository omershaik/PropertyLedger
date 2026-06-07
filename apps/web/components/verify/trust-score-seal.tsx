import type { Grade } from "@propertyledger/api-schemas";
import { formatScore, gradeLabel } from "@/lib/format";

/**
 * The Trust Score block. The single loudest element on the page —
 * everything else is restrained to let this carry the weight.
 *
 * Brand: Cormorant numeral at ~120px (the "ancient and confident" cut),
 * Emerald color (the trust accent), Gold seal mark above, JetBrains Mono
 * eyebrow below.
 */
export function TrustScoreSeal({ score, grade }: { score: number; grade: Grade }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <span
        aria-hidden
        className="flex h-12 w-12 items-center justify-center rounded-full bg-pl-gold text-pl-paper"
        style={{ fontFamily: "var(--font-display)" }}
      >
        <span className="text-xl font-medium leading-none">P</span>
      </span>

      <div
        className="flex items-baseline gap-3 text-pl-emerald"
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 500,
          letterSpacing: "-0.03em",
          lineHeight: 1,
        }}
      >
        <span className="text-7xl sm:text-8xl">{formatScore(score)}</span>
        <span className="text-pl-text-faint text-2xl sm:text-3xl">/&nbsp;1,000</span>
      </div>

      <div className="flex items-center gap-3">
        <span
          className="rounded-sm border border-pl-gold bg-pl-gold-bg px-3 py-1 text-pl-gold text-sm tracking-[0.18em] font-mono"
          style={{ textTransform: "uppercase" }}
        >
          Grade {grade}
        </span>
        <span className="text-[11px] uppercase tracking-[0.22em] text-pl-text-muted font-mono">
          {gradeLabel(grade)}
        </span>
      </div>
    </div>
  );
}
