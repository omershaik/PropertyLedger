import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Brand-vocabulary discipline test.
 *
 * Per CLAUDE.md and the brand guidelines, the public verification surface
 * must NEVER use these words in user-facing copy:
 *
 *   blockchain, crypto, web3, NFT, token, wallet, decentralized, immutable,
 *   minted, on-chain
 *
 * It MAY use:
 *
 *   verifiable, tamper-proof, permanent record, publicly auditable, anchored
 *
 * This test scans the rendered page files (.tsx) and the verify components,
 * stripping JSX attribute names and TypeScript identifiers, and fails the
 * build if any forbidden word appears in user-visible string contexts.
 *
 * Heuristic: we look at the raw file source, then strip code keywords that
 * happen to look like our forbidden list (e.g. `import` is fine even though
 * we're scanning for "import"-shaped substrings). We restrict the check to
 * string and JSX-text content where possible.
 */

const FORBIDDEN = [
  "blockchain",
  "crypto",
  "web3",
  "nft",
  "wallet",
  "decentralized",
  "immutable",
  "minted",
  "on-chain",
];

// "token" is too generic to scan for (it's a common code-word in CSS tokens,
// design tokens, JWT tokens, etc.) — we scan for "tokenized" / "tokenize"
// instead, which is unambiguously the web3-vocab usage.
const FORBIDDEN_PARTIAL = ["tokenized", "tokenize"];

const VERIFY_DIR = join(__dirname, ".");
const COMPONENTS_DIR = join(__dirname, "..", "..", "..", "components", "verify");

function* walkTsx(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      yield* walkTsx(full);
      continue;
    }
    if (entry.endsWith(".tsx") || entry.endsWith(".ts")) {
      // Skip the test file itself (we obviously contain the forbidden words).
      if (entry.endsWith(".test.ts") || entry.endsWith(".test.tsx")) continue;
      yield full;
    }
  }
}

function scanFile(path: string): string[] {
  const src = readFileSync(path, "utf8").toLowerCase();
  // Strip block + line comments. Imports and `from "..."` lines are kept; the
  // forbidden list contains nothing that appears in our import paths.
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*$/gm, " ");

  const offenders: string[] = [];
  for (const word of FORBIDDEN) {
    // Word-boundary check so "blockchain" matches but "anti-blockchain" wouldn't
    // accidentally pass. Note: `\b` doesn't work cleanly across hyphens, so we
    // use a manual character check.
    const re = new RegExp(`(?:^|[^a-z0-9-])${escapeRegExp(word)}(?:$|[^a-z0-9-])`, "g");
    if (re.test(stripped)) offenders.push(word);
  }
  for (const word of FORBIDDEN_PARTIAL) {
    if (stripped.includes(word)) offenders.push(word);
  }
  return offenders;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

describe("verification page — brand vocabulary discipline", () => {
  it("never uses blockchain/crypto/web3 vocabulary in user-facing source", () => {
    const violations: Array<{ file: string; words: string[] }> = [];
    const dirs = [VERIFY_DIR, COMPONENTS_DIR];
    for (const dir of dirs) {
      for (const file of walkTsx(dir)) {
        const offenders = scanFile(file);
        if (offenders.length > 0) {
          violations.push({ file, words: offenders });
        }
      }
    }
    if (violations.length > 0) {
      const lines = violations
        .map((v) => `  ${v.file}: ${v.words.join(", ")}`)
        .join("\n");
      throw new Error(`forbidden brand vocabulary in verification page sources:\n${lines}`);
    }
    expect(violations).toHaveLength(0);
  });
});
