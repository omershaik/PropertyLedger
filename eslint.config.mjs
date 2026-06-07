// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/**
 * Root ESLint flat config.
 *
 * Apps and packages may extend this with their own per-workspace `eslint.config.mjs`
 * (e.g. apps/web adds the Next.js plugin). Keep this file framework-agnostic.
 */
export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/coverage/**",
      "contracts/out/**",
      "contracts/cache/**",
      "contracts/lib/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Turn down noise that fights with our domain code (Drizzle, Zod, viem).
      "@typescript-eslint/consistent-type-definitions": ["error", "interface"],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      // The CLAUDE.md rule: any only as an explicit escape hatch.
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // Config files run on Node directly; relax type-aware rules for them.
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
