import type { Grade } from "@propertyledger/api-schemas";

/**
 * Pure formatting helpers used by the verification page.
 *
 * Brand discipline (CLAUDE.md + brand guidelines):
 *   - Numbers and dates render in plain Indian English; never locale-formatted
 *     in a way that changes by browser locale.
 *   - The grade label uses heritage-certificate language ("TRUSTED",
 *     "VERIFIED", etc.), never "approved" / "passed" / startup-y wording.
 */

/** Render a 0–1000 score with thousands separator. "1000" → "1,000". */
export function formatScore(score: number): string {
  return new Intl.NumberFormat("en-IN").format(score);
}

/**
 * Format a UTC date for the public verification page. We always render in
 * "DD MMM YYYY" form (e.g. "04 Jun 2026") — locale-independent and
 * deed-style.
 */
export function formatVerificationDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = MONTHS_SHORT[d.getUTCMonth()];
  const year = String(d.getUTCFullYear());
  return `${day} ${month ?? "—"} ${year}`;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Heritage-certificate label for each grade band.
 *
 * Rule: never "PASS"/"APPROVED"/"GOOD". The label is what the buyer reads
 * first; it's a stamp word, not an evaluation.
 */
export function gradeLabel(grade: Grade): string {
  switch (grade) {
    case "A":
      return "TRUSTED";
    case "B":
      return "VERIFIED";
    case "C":
      return "REVIEWED";
    case "D":
      return "FLAGGED";
  }
}

/**
 * Truncate a `0x`-prefixed hex string to a "0xabc…123" form for display.
 * Keeps the first 6 hex characters and the last 4. Full hash stays available
 * to copy via the title attribute.
 */
export function shortHex(hex: string): string {
  if (!hex.startsWith("0x")) return hex;
  if (hex.length <= 12) return hex;
  return `${hex.slice(0, 8)}…${hex.slice(-4)}`;
}
