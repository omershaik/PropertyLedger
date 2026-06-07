/**
 * Category strip — the row of "Title ✓ RERA ✓ Litigation ✓ Approvals ✓".
 *
 * For now the API doesn't surface per-category breakdown in the public
 * certificate response (only the aggregate score + grade), so we render the
 * fixed list of categories with neutral checkmarks. When the API exposes a
 * per-category roll-up, this component switches to data-driven rendering.
 *
 * Brand discipline: never "PASS" / "FAIL" / "GOOD" / "BAD" — just the
 * category name and a check mark, the way a stamped ledger would.
 */

const CATEGORIES = [
  "Title chain",
  "Encumbrance",
  "RERA",
  "Land use",
  "Promoter",
  "Verification",
] as const;

export function CategoryChecks() {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {CATEGORIES.map((label) => (
        <li
          key={label}
          className="flex items-center gap-2 text-sm text-pl-text-soft"
        >
          <CheckMark />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

function CheckMark() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M2.5 7.5L5.5 10.5L11.5 3.5"
        stroke="var(--color-pl-emerald)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
