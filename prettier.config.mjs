/** @type {import("prettier").Config} */
export default {
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  trailingComma: "all",
  arrowParens: "always",
  bracketSpacing: true,
  bracketSameLine: false,
  endOfLine: "lf",
  plugins: ["prettier-plugin-organize-imports", "prettier-plugin-tailwindcss"],
  // Solidity is formatted by `forge fmt`, not Prettier — keep it out of Prettier's path.
};
