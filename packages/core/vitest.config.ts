import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    server: {
      deps: {
        // Force workspace packages through Vitest's transformer to dodge the
        // ERR_LOAD_URL we hit when v8 coverage eager-loads cross-package imports.
        inline: [/^@propertyledger\//],
      },
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/index.ts",
        // Pure type/interface declaration modules — no executable code, so v8
        // marks them 0% no matter what. Excluded from coverage measurement;
        // structural correctness is enforced by the strict TS compiler.
        "src/property/types.ts",
        "src/property/events.ts",
        "src/property/records.ts",
        "src/audit/types.ts",
        "src/certificate/types.ts",
      ],
      // CLAUDE.md: core domain logic ≥ 90%.
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
