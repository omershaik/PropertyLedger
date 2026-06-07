import { defineConfig } from "vitest/config";

/**
 * First Vitest config in the monorepo. Pattern for other packages:
 *   - `environment: "node"` for backend / pure packages.
 *   - `environment: "jsdom"` only for frontend component tests.
 *   - Co-locate tests as `foo.test.ts` next to `foo.ts`. Integration tests
 *     get an `.integration.test.ts` suffix so we can split fast vs. slow runs.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],

    // Force workspace packages through Vitest's transformer rather than
    // Node's native ESM loader. Without this, `@propertyledger/core`'s
    // TypeScript source is loaded directly by Node and v8 coverage's
    // eager-load step throws ERR_LOAD_URL on some Node + macOS combos.
    server: {
      deps: {
        inline: [/^@propertyledger\//],
      },
    },

    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/index.ts"],
      // Only count files actually exercised by tests. Vitest 2.x defaults
      // this to true, which eager-loads every matching file for "untouched"
      // coverage — that breaks on cross-package imports under v8 coverage.
      // Every source file in this package is imported by at least one test,
      // so `all: false` does not hide any uncovered code.
      all: false,
      thresholds: {
        // CLAUDE.md: core domain logic ≥ 90% coverage. ULPIN is core.
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
