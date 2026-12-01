import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import jsdoc from "eslint-plugin-jsdoc";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["lib/"]),
  {
    files: ["**/*.ts"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      jsdoc.configs["flat/recommended-typescript"],
      prettier,
    ],
    languageOptions: {
      parserOptions: {
        project: "./tsconfig.json",
      },
    },
    rules: {
      "no-console": process.env.NODE_ENV === "production" ? "error" : "off",
      "no-debugger": process.env.NODE_ENV === "production" ? "error" : "off",
      "jsdoc/require-returns": 0,
      "jsdoc/require-jsdoc": [
        "warn",
        {
          publicOnly: true,
          contexts: [
            "TSTypeAliasDeclaration",
            "TSInterfaceDeclaration",
            "TSPropertySignature",
            "TSMethodSignature",
            "ExportNamedDeclaration > VariableDeclaration",
          ],
        },
      ],
      "jsdoc/require-param": 0,
      "jsdoc/require-throws": 1,
      "jsdoc/require-description-complete-sentence": 1,
      "jsdoc/check-param-names": [1, { checkDestructured: false }],
      // Like param and return types, yield types come from TypeScript.
      "jsdoc/require-yields-type": 0,
      "@typescript-eslint/no-floating-promises": "error",
      // Required by verbatimModuleSyntax, so type-only imports are erased.
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { fixStyle: "inline-type-imports" },
      ],
      // An import with only inline type specifiers would still be emitted as a
      // side-effect import, which fails at runtime for type-only packages.
      "@typescript-eslint/no-import-type-side-effects": "error",
    },
  },
]);
