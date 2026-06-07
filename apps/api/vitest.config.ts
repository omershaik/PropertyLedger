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
  },
});
