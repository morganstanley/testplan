import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const unusedVars = [
  "error",
  {
    args: "none",
    caughtErrors: "none",
    ignoreRestSiblings: true,
    varsIgnorePattern: "^React$",
  },
];

export default defineConfig([
  { ignores: ["build", "src/Parser/SearchFieldParser.js"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx}"],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "no-unused-vars": unusedVars,
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended],
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": unusedVars,
      "prefer-const": "off",
    },
  },
  {
    files: ["src/Common/{fakeReport,sampleReports}.js"],
    rules: { "no-loss-of-precision": "off" },
  },
]);
