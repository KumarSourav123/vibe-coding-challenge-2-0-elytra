import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  {
    rules: {
      // Keep the codebase free of dead imports and variables.
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }],
      // Strict equality everywhere, except the intentional `== null` check.
      eqeqeq: ["error", "always", { null: "ignore" }],
      "prefer-const": "error",
      "no-var": "error",
      // A missing import must fail here, not in the browser.
      "no-undef": "error",
      "react/jsx-no-undef": "error",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "node_modules/**"]),
]);
